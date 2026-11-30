// The government of a nation, shared by the game (and its preview) and the server so both follow
// the same rules. A nation is founded in data/groups.mjs (100 joined-up plots, an Emperor); this
// file is what the Emperor does with it afterwards.
//
//   - The Emperor builds a Castle on the nation's land (Builder View) and pays to open the Head
//     Office in it. Government business is done there, in person.
//   - The Emperor appoints ministers from the citizens: a Prime Minister, a Minister of Finance
//     and a Minister of the Interior.
//   - The Minister of Finance names the nation's currency and sets what a note is worth, sets the
//     fees and taxes, and makes trade deals with other nations.
//   - Every fee goes into the National Vault. What is paid out of it is written in a ledger that
//     every citizen can read.
//   - Players get a nation's passport at its castle. Nobody holds more than two.
//   - A new nation has no flag and no passport of its own: its Emperor designs both (colours,
//     pattern, emblem, passport cover, a motto) before it gives a single passport. Founding a
//     nation means giving up every other passport you held (see groups.mjs foundNation).
//   - A nation with a government may close its land to foreigners: they then need its visa to
//     walk onto it. The Emperor or the Minister of the Interior sets the rules (visas needed, the
//     fee for each day, approving every one or letting them through at once), decides on each
//     request, takes visas back, and may ban a whole race, the holders of another nation's
//     passport, or one player. A ban keeps them out even with a visa.
//
// Everything lives on the nation records inside the groups state ({ nations, deals, next }), and
// each act changes that state in place. Money is counted in Copper.
import { cleanText } from './social.mjs';
import { moneyWords, SILVER, GOLD } from './money.mjs';
import { CELL, BUILDINGS, placeBuilding, pieceKey, buildingSize } from './building.mjs';
import { RACES } from './game-data.mjs';
import { VISAS, PURPOSES } from './visas.mjs';

export const MAX_PASSPORTS = 2;
export const OFFICE_FEE = 5 * GOLD;        // opening the Head Office in a castle
export const PASSPORT_FEE = 5 * SILVER;    // what a new nation charges until its minister changes it
export const PASSPORT_FEE_MAX = 10 * GOLD;
export const MARKET_MAX = 10;              // % of the coins in a trade on the nation's land (citizens)
export const TARIFF_MAX = 25;              // % for foreigners
export const SPREAD_MAX = 5;               // % the Treasury keeps when it sells or buys back notes
export const NOTE_MIN = 1, NOTE_MAX = 10000; // what one note may be worth, in Copper
export const NOTE_STEP = 0.1;              // the value moves at most this share in a day
export const MINISTER_PAY_SHARE = 0.25;    // a minister pays out at most this share of the free vault at a time
export const CHANGE_FEE = 100 * GOLD;     // changing the flag (here) or the nation's name (groups.mjs) once set: a great deal
export const CAPITAL_FEE = CHANGE_FEE;     // moving the capital (the Head Office) to another castle: as much again
export const VISA_DAY_FEE_MAX = GOLD;      // what a nation may charge for each day of its visa
export const VISA_ASKS_MAX = 50, BANS_MAX = 100;
export const SEAT_REACH = 45;              // metres from the middle of the castle
const DAY = 24 * 3600 * 1000;
const LOG_KEEP = 30;

export const POSTS = {
  pm: { name: 'Prime Minister', text: 'Stands in for the Emperor: may do the work of every minister, and appoint the other ministers.' },
  finance: { name: 'Minister of Finance', text: 'The currency and its value, fees and taxes, trade deals, and payments from the vault.' },
  interior: { name: 'Minister of the Interior', text: 'Passports: who gets one, who loses one, and whether the borders are open.' },
};

// ---------- the flag and the passport ----------
// No religious symbols: emblems are beasts, tools, buildings and the land.
export const FLAG_COLOURS = {
  crimson: '#a3222a', scarlet: '#d8342c', orange: '#de7a26', gold: '#e0b030', white: '#f3efe4', silver: '#a9aeb5',
  black: '#1c1c1f', brown: '#6b4a2b', forest: '#2e6b3a', emerald: '#2fa36b', sky: '#5a9bd4', navy: '#1f3263', purple: '#5b3a85',
};
export const FLAG_PATTERNS = {
  plain: 'Plain', halves: 'Two bands', bands: 'Three bands', pales: 'Three stripes, upright', diagonal: 'Split corner to corner',
  border: 'Bordered', chevron: 'Chevron at the pole', saltire: 'Diagonal cross',
};
export const EMBLEMS = {
  none: { name: 'None', icon: '' }, lion: { name: 'Lion', icon: '🦁' }, eagle: { name: 'Eagle', icon: '🦅' }, dragon: { name: 'Dragon', icon: '🐉' },
  wolf: { name: 'Wolf', icon: '🐺' }, horse: { name: 'Horse', icon: '🐎' }, tree: { name: 'Tree', icon: '🌳' }, castle: { name: 'Castle', icon: '🏰' },
  swords: { name: 'Crossed swords', icon: '⚔️' }, crown: { name: 'Crown', icon: '👑' }, mountain: { name: 'Mountain', icon: '⛰️' },
  wave: { name: 'Wave', icon: '🌊' }, sun: { name: 'Sun', icon: '☀️' }, key: { name: 'Key', icon: '🗝️' }, anvil: { name: 'Hammer and pick', icon: '⚒️' },
  wheat: { name: 'Wheat', icon: '🌾' }, shield: { name: 'Shield', icon: '🛡️' },
};
// the parts of a flag/passport design in a request, checked: { flag, cover, motto } or { error }
export function checkDesign(body) {
  const cols = [body?.c1, body?.c2, body?.c3].map(String);
  if (!FLAG_PATTERNS[body?.pattern]) return { error: 'Choose a pattern for the flag.' };
  if (!cols.every((c) => FLAG_COLOURS[c])) return { error: 'Choose the flag\'s colours.' };
  if (cols[0] === cols[1]) return { error: 'The flag needs two different colours at least.' };
  if (!EMBLEMS[body?.emblem]) return { error: 'Choose an emblem (or none).' };
  if (!FLAG_COLOURS[body?.cover]) return { error: 'Choose a colour for the passport cover.' };
  const motto = String(body?.motto || '').trim().replace(/\s+/g, ' ');
  if (motto.length > 40) return { error: 'A motto is at most 40 letters.' };
  if (motto && cleanText(motto) !== motto) return { error: 'Choose a cleaner motto.' };
  return { flag: { pattern: body.pattern, colours: cols, emblem: body.emblem }, cover: body.cover, motto };
}
const sameFlag = (a, b) => !!a && !!b && a.pattern === b.pattern && a.emblem === b.emblem && a.colours.join() === b.colours.join();
// does the nation have its own flag and passport yet?
export const designed = (n) => !!(n.flag && n.cover);

const low = (s) => String(s || '').trim().toLowerCase();
const same = (a, b) => low(a) === low(b);
const whole = (v) => (Number.isInteger(Number(v)) ? Number(v) : NaN);

// A nation's government, with everything a nation founded before this had not yet got
export function gov(n) {
  n.posts ||= {};
  n.citizens ||= [];
  n.asks ||= [];
  n.passed ||= [];
  n.fees ||= { passport: PASSPORT_FEE, market: 0, tariff: 0, spread: 2 };
  n.vault ||= 0;
  n.held ||= {};
  n.due ||= {};
  n.log ||= [];
  n.entry ||= { need: false, fee: 0, auto: false };
  n.bans ||= { races: [], nations: [], players: [] };
  n.visas ||= {};
  n.visaAsks ||= [];
  return n;
}
export const nationById = (s, id) => { const n = (s.nations || []).find((x) => x.id === Number(id)); return n ? gov(n) : null; };
export const isCitizen = (n, name) => same(n.emperor, name) || (n.citizens || []).some((c) => same(c, name));
// the nations whose passport a player holds (an Emperor holds their own nation's)
export const passportsOf = (s, name) => (s.nations || []).filter((n) => isCitizen(n, name));
export const roleOf = (n, name) => (same(n.emperor, name) ? 'emperor' : Object.keys(POSTS).find((p) => same(n.posts?.[p], name)) || (isCitizen(n, name) ? 'citizen' : null));
export const roleName = (role) => (role === 'emperor' ? 'Emperor' : POSTS[role]?.name || (role === 'citizen' ? 'Citizen' : ''));
// may this player do the work of that post?
const may = (n, name, post) => { const r = roleOf(n, name); return r === 'emperor' || r === 'pm' || r === post; };

// ---------- the castle ----------
// The Head Office opens in a Castle or a Great castle (the ruler's ready-made buildings) standing
// whole on the Emperor's land. `keys` is the set of pieceKey()s of everything the Emperor has built.
// A seat is { x, z, r, t, s } (t: which castle, s: its size; seats saved before Great castles have
// neither: a 'castle' of its usual size then).
const SEATS = ['castle', 'great_castle'];
const CASTLES = Object.fromEntries(SEATS.map((t) => [t, BUILDINGS[t].sizes.map((_, s) => [0, 1, 2, 3].map((r) => placeBuilding(t, 0, 0, r, s)))]));
const seatSize = (t, s) => (Number.isInteger(s) && CASTLES[t]?.[s] ? s : BUILDINGS[t]?.def ?? 0);
const stands = (keys, x, z, r, t = 'castle', s) => !!CASTLES[t] && CASTLES[t][seatSize(t, s)][r].every((p) => keys.has(pieceKey({ ...p, x: p.x + x, z: p.z + z })));
export const seatStands = (keys, seat) => !!seat && stands(keys, seat.x, seat.z, seat.r, seat.t, seat.s);
// the castle a player standing at `at` ({ x, z } in metres) is inside, as { x, z, r, t, s }, or null
export function castleAround(keys, at) {
  if (!Number.isFinite(at?.x) || !Number.isFinite(at?.z)) return null;
  const cx = Math.floor(at.x / CELL), cz = Math.floor(at.z / CELL);
  for (const t of SEATS) {
    for (let s = CASTLES[t].length - 1; s >= 0; s--) {
      const n = buildingSize(t, 0, s)[0] - 1;
      for (let x = cx - n; x <= cx; x++) for (let z = cz - n; z <= cz; z++) {
        if (!keys.has(pieceKey({ t: 'foundation', x, z, l: 0 }))) continue;
        for (let r = 0; r < 4; r++) if (stands(keys, x, z, r, t, s)) return { x, z, r, t, s };
      }
    }
  }
  return null;
}
export const seatCentre = (seat) => { const t = seat.t || 'castle', h = buildingSize(t, 0, seatSize(t, seat.s))[0] / 2; return { x: (seat.x + h) * CELL, z: (seat.z + h) * CELL }; };
// a player whose place isn't known (never saved) is given the benefit of the doubt, as at the Bank
const atSeat = (at, seat) => { const c = seatCentre(seat); return !Number.isFinite(at?.x) || Math.hypot(at.x - c.x, at.z - c.z) < SEAT_REACH; };

// ---------- money ----------
// The vault must always hold what the notes in people's hands are worth, so the Treasury can buy
// every one of them back. Only what is above that is free to spend.
const notesOut = (n) => Object.values(n.held || {}).reduce((a, b) => a + b, 0);
export const reserveOf = (n) => (n.cur ? n.cur.value * notesOut(n) : 0);
export const freeVault = (n) => Math.max(0, (n.vault || 0) - reserveOf(n));
const feeOn = (amount, pct) => Math.ceil(amount * pct / 100);
// how far the value may be moved today: within NOTE_STEP of what it was when the day began
export function valueRange(cur, now = Date.now()) {
  const base = now - (cur.day || 0) < DAY ? cur.base : cur.value;
  const step = Math.max(1, Math.round(base * NOTE_STEP));
  return { min: Math.max(NOTE_MIN, base - step), max: Math.min(NOTE_MAX, base + step) };
}

function checkName(raw, what) {
  const name = String(raw || '').trim().replace(/\s+/g, ' ');
  if (name.length < 3 || name.length > 20) return { error: `A ${what} name is 3 to 20 letters long.` };
  if (!/^[A-Za-z ']+$/.test(name)) return { error: 'Use only letters and spaces in the name.' };
  if (cleanText(name) !== name) return { error: 'Choose a cleaner name.' };
  return { name };
}
function note(n, who, text, now) {
  n.log.push({ at: now, who, text });
  if (n.log.length > LOG_KEEP) n.log.splice(0, n.log.length - LOG_KEEP);
}

// ---------- entering a nation's land ----------
// Why `name` (of race `race`) is kept off the nation's land: 'race', 'nation', 'player', or null
export function banOf(s, n, name, race) {
  gov(n);
  if (isCitizen(n, name)) return null;
  if (n.bans.players.some((p) => same(p, name))) return 'player';
  if (race && n.bans.races.includes(race)) return 'race';
  if (passportsOf(s, name).some((o) => n.bans.nations.includes(o.id))) return 'nation';
  return null;
}
export const visaOf = (n, name, now = Date.now()) => { const v = gov(n).visas[low(name)]; return v && v.until > now ? v : null; };
// May `name` walk onto the nation's land? 'citizen', 'free', 'visa' (they hold one), or, when
// not, 'banned' or 'need' (a visa)
export function entryOf(s, n, name, race, now = Date.now()) {
  gov(n);
  if (isCitizen(n, name)) return 'citizen';
  if (!n.seat) return 'free'; // (no government, no border guards)
  if (banOf(s, n, name, race)) return 'banned';
  if (!n.entry.need) return 'free';
  return visaOf(n, name, now) ? 'visa' : 'need';
}
function stampNationVisa(n, ask, now) {
  const old = visaOf(n, ask.name, now);
  n.visas[low(ask.name)] = { name: ask.name, kind: ask.kind, purpose: ask.purpose, until: Math.max(old?.until || 0, now) + VISAS[ask.kind].days * DAY };
  // visas long run out are forgotten
  for (const [k, v] of Object.entries(n.visas)) if (v.until < now - DAY) delete n.visas[k];
}

// ---------- trade deals ----------
// Two nations with a deal: each other's citizens pay the deal's rate instead of the tariff on
// trades, and swap one nation's notes for the other's with no charge.
export const dealBetween = (s, a, b) => (s.deals || []).find((d) => d.state === 'on' && ((d.a === a && d.b === b) || (d.a === b && d.b === a))) || null;

// What share (in %) of the coins a player receives in a trade on `n`'s land goes to its vault
export function dutyRate(s, n, name) {
  gov(n);
  if (!n.seat) return 0;
  if (isCitizen(n, name)) return n.fees.market;
  let rate = n.fees.tariff;
  for (const other of passportsOf(s, name)) { const d = dealBetween(s, n.id, other.id); if (d) rate = Math.min(rate, d.rate); }
  return rate;
}
// The nation whose land a trade stands on takes its cut of the coins each side receives.
// `coins`: { name: coins they are about to receive }. Returns { name in small letters: cut } and
// fills the vault.
export function takeDuty(s, n, coins, now = Date.now()) {
  const cuts = {};
  let total = 0;
  for (const [name, got] of Object.entries(coins)) {
    const cut = Math.floor(got * dutyRate(s, n, name) / 100);
    if (cut > 0) { cuts[low(name)] = cut; total += cut; }
  }
  if (total) { n.vault += total; note(n, 'Market', `Tax on a trade: ${moneyWords(total)}`, now); }
  return cuts;
}

// what a player in a trade on nation `soil`'s land is told before they confirm
export function dutyView(s, soil, me) {
  const n = soil ? nationById(s, soil) : null;
  return n?.seat ? { nation: n.name, rate: dutyRate(s, n, me) } : null;
}
// the nation (with a government) that the plot's owner rules, if any
export const nationOfEmperor = (s, name) => { const n = (s.nations || []).find((x) => same(x.emperor, name)); return n?.seat ? n : null; };

// ---------- everything a player can do ----------
// `body`: { op, nation (id), ... }. `ctx`: { now, coins (the player's purse), at ({ x, z } where
// they stand), keys (pieceKeys of what the nation's Emperor has built) }.
// Returns { ok, text, delta (change to the player's purse) } or { error }.
export function act(s, me, body, ctx) {
  const now = ctx.now ?? Date.now();
  const n = nationById(s, body?.nation);
  if (!n) return { error: 'There is no such nation.' };
  s.deals ||= [];
  const role = roleOf(n, me);
  const open = seatStands(ctx.keys, n.seat);
  const here = open && atSeat(ctx.at, n.seat);
  const needOffice = () => (!n.seat ? { error: `${n.name} has no Head Office yet. Its Emperor must build a Castle and open one.` }
    : !open ? { error: `The castle of ${n.name} no longer stands whole. Its Emperor must rebuild it or open the Head Office in another castle.` }
      : !here ? { error: `Go to the Head Office in the castle of ${n.name} to do that.` } : null);
  const needPost = (post) => (may(n, me, post) ? needOffice() : { error: `Only the Emperor, the Prime Minister or the ${POSTS[post].name} can do that.` });
  const pay = (cost) => (ctx.coins < cost ? { error: `You need ${moneyWords(cost)}.`, need: cost } : null);
  const count = passportsOf(s, me).length;
  let stop;

  switch (body.op) {
    // --- the Emperor ---
    // The Head Office is the nation's capital. Opening it the first time costs OFFICE_FEE; moving it
    // to another castle, on any of the Emperor's lands or islands, costs CAPITAL_FEE, whether or not
    // the old castle still stands (rebuilt where it stood, it is the capital again by itself).
    case 'office': {
      if (role !== 'emperor') return { error: 'Only the Emperor can open the Head Office.' };
      const seat = castleAround(ctx.keys, ctx.at);
      const again = !!n.seat && seat?.x === n.seat.x && seat?.z === n.seat.z;
      if (open && (!seat || again)) return { error: seat ? 'Your capital is already here.' : 'To move your capital, stand inside another finished Castle of yours.' };
      if (!seat) return { error: 'Stand inside your finished Castle to open the Head Office there. Build one first in the Builder View (Castle and city).' };
      const moving = !!n.seat && !again, cost = moving ? CAPITAL_FEE : OFFICE_FEE;
      if ((stop = pay(cost))) return stop;
      n.seat = seat;
      note(n, me, moving ? 'Moved the capital to another castle' : 'Opened the Head Office', now);
      return { ok: true, delta: -cost, text: moving ? `The capital of ${n.name} has moved here. It cost ${moneyWords(cost)}.` : `The Head Office of ${n.name} is open. Appoint your ministers.` };
    }
    case 'appoint': {
      const post = String(body.post);
      if (!POSTS[post]) return { error: 'Choose a post.' };
      if (!(role === 'emperor' || (role === 'pm' && post !== 'pm'))) return { error: post === 'pm' ? 'Only the Emperor appoints the Prime Minister.' : 'Only the Emperor or the Prime Minister appoints ministers.' };
      if ((stop = needOffice())) return stop;
      if (!body.name) {
        if (!n.posts[post]) return { error: 'Nobody holds that post.' };
        note(n, me, `Dismissed ${n.posts[post]} as ${POSTS[post].name}`, now);
        delete n.posts[post];
        return { ok: true, text: `The post of ${POSTS[post].name} is empty.` };
      }
      const who = n.citizens.find((c) => same(c, body.name));
      if (!who) return { error: 'A minister must hold your nation\'s passport (and the Emperor holds no post).' };
      for (const p of Object.keys(POSTS)) if (same(n.posts[p], who)) delete n.posts[p];
      n.posts[post] = who;
      note(n, me, `Appointed ${who} as ${POSTS[post].name}`, now);
      return { ok: true, text: `${who} is now ${POSTS[post].name}.` };
    }

    // the flag, the passport cover and the motto: the Emperor's to design, from anywhere
    case 'design': {
      if (role !== 'emperor') return { error: 'Only the Emperor designs the flag and the passport.' };
      const d = checkDesign(body);
      if (d.error) return d;
      const copy = s.nations.find((x) => x !== n && sameFlag(x.flag, d.flag));
      if (copy) return { error: `That is the flag of ${copy.name}. Make yours your own.` };
      const first = !designed(n);
      if (!first && (stop = pay(CHANGE_FEE))) return stop;
      n.flag = d.flag; n.cover = d.cover; n.motto = d.motto;
      note(n, me, first ? 'Raised the flag and issued the first passports' : 'Changed the flag and the passport', now);
      return { ok: true, delta: first ? 0 : -CHANGE_FEE, text: first ? `The flag of ${n.name} is raised, and its passport is ready.` : `The new flag and passport are in use. The change cost ${moneyWords(CHANGE_FEE)}.` };
    }

    // --- the Minister of the Interior: who may come onto the land ---
    case 'entry': {
      if ((stop = needPost('interior'))) return stop;
      const fee = whole(body.fee);
      if (!(fee >= 0 && fee <= VISA_DAY_FEE_MAX)) return { error: `A visa costs 0 to ${moneyWords(VISA_DAY_FEE_MAX)} for each day.` };
      n.entry = { need: body.need === true, fee, auto: body.auto === true };
      note(n, me, n.entry.need ? `Foreigners need a visa: ${moneyWords(fee) || 'free'} a day, ${n.entry.auto ? 'given at once' : 'each one approved'}` : 'Foreigners may come in without a visa', now);
      return { ok: true, text: n.entry.need ? 'Foreigners now need a visa to come onto your land.' : 'Your land is open to visitors.' };
    }
    case 'ban': {
      if ((stop = needPost('interior'))) return stop;
      const list = { race: 'races', nation: 'nations', player: 'players' }[body.kind];
      if (!list) return { error: 'Ban whom?' };
      let v = body.kind === 'nation' ? Number(body.value) : String(body.value || '').trim();
      if (body.kind === 'race' && !RACES[v]) return { error: 'Choose a race.' };
      if (body.kind === 'nation' && (!nationById(s, v) || v === n.id)) return { error: 'Choose another nation.' };
      if (body.kind === 'player') {
        if (!/^[A-Za-z0-9_]{2,16}$/.test(v)) return { error: 'Write the player\'s name.' };
        if (isCitizen(n, v)) return { error: 'They hold your passport. Take it back first.' };
      }
      const label = body.kind === 'race' ? RACES[v].name : body.kind === 'nation' ? `holders of the ${nationById(s, v).name} passport` : v;
      if (body.on === false) {
        n.bans[list] = n.bans[list].filter((x) => (body.kind === 'player' ? !same(x, v) : x !== v));
        note(n, me, `Lifted the ban on ${label}`, now);
        return { ok: true, text: `${label} may come again.` };
      }
      if (n.bans[list].some((x) => (body.kind === 'player' ? same(x, v) : x === v))) return { error: 'Already banned.' };
      if (Object.values(n.bans).flat().length >= BANS_MAX) return { error: `A nation keeps at most ${BANS_MAX} bans.` };
      n.bans[list].push(v);
      if (body.kind === 'player') { delete n.visas[low(v)]; n.visaAsks = n.visaAsks.filter((a) => !same(a.name, v)); }
      note(n, me, `Banned ${label} from the land`, now);
      return { ok: true, text: `${label[0].toUpperCase()}${label.slice(1)} may not come onto your land, visa or not.` };
    }
    case 'visa-decide': {
      if ((stop = needPost('interior'))) return stop;
      const ask = n.visaAsks.find((a) => same(a.name, body.name));
      if (!ask) return { error: 'That request has gone.' };
      n.visaAsks = n.visaAsks.filter((a) => a !== ask);
      if (body.accept === true) { stampNationVisa(n, ask, now); n.vault += ask.paid; }
      else if (ask.paid) n.due[low(ask.name)] = (n.due[low(ask.name)] || 0) + ask.paid; // the fee goes back
      note(n, me, `${body.accept === true ? 'Gave' : 'Declined'} a visa for ${ask.name}`, now);
      return { ok: true, text: body.accept === true ? `${ask.name} has a visa.` : `${ask.name}'s visa is declined${ask.paid ? ' and the fee is waiting for them to collect' : ''}.` };
    }
    case 'visa-revoke': {
      if ((stop = needPost('interior'))) return stop;
      const v = visaOf(n, body.name, now);
      if (!v) return { error: 'They hold no visa.' };
      delete n.visas[low(v.name)];
      note(n, me, `Took back the visa of ${v.name}`, now);
      return { ok: true, text: `${v.name}'s visa is cancelled.` };
    }

    // --- the Minister of Finance ---
    case 'currency': {
      if ((stop = needPost('finance'))) return stop;
      const value = whole(body.value);
      if (!(value >= NOTE_MIN && value <= NOTE_MAX)) return { error: `One note is worth ${NOTE_MIN} to ${NOTE_MAX} Copper.` };
      if (!n.cur) {
        const check = checkName(body.name, 'currency');
        if (check.error) return check;
        if (s.nations.some((x) => x.cur && same(x.cur.name, check.name))) return { error: 'Another nation already prints notes with that name.' };
        n.cur = { name: check.name, value, base: value, day: now };
        note(n, me, `Founded the currency: the ${check.name}, worth ${moneyWords(value)}`, now);
        return { ok: true, text: `${n.name} now prints the ${check.name}.` };
      }
      const range = valueRange(n.cur, now);
      if (value < range.min || value > range.max) return { error: `The value can move only ${NOTE_STEP * 100}% in a day: between ${range.min} and ${range.max} Copper today.` };
      if (value * notesOut(n) > n.vault) return { error: 'The vault can\'t back every note at that value. Fill the vault first.' };
      if (now - (n.cur.day || 0) >= DAY) { n.cur.base = n.cur.value; n.cur.day = now; }
      note(n, me, `Set the ${n.cur.name} at ${moneyWords(value)} (was ${moneyWords(n.cur.value)})`, now);
      n.cur.value = value;
      return { ok: true, text: `One ${n.cur.name} is now worth ${moneyWords(value)}.` };
    }
    case 'fees': {
      if ((stop = needPost('finance'))) return stop;
      const f = { passport: whole(body.passport), market: whole(body.market), tariff: whole(body.tariff), spread: whole(body.spread) };
      if (!(f.passport >= 0 && f.passport <= PASSPORT_FEE_MAX)) return { error: `The passport fee is at most ${moneyWords(PASSPORT_FEE_MAX)}.` };
      if (!(f.market >= 0 && f.market <= MARKET_MAX)) return { error: `The market tax is 0 to ${MARKET_MAX}%.` };
      if (!(f.tariff >= f.market && f.tariff <= TARIFF_MAX)) return { error: `The tariff is at least the market tax and at most ${TARIFF_MAX}%.` };
      if (!(f.spread >= 0 && f.spread <= SPREAD_MAX)) return { error: `The Treasury keeps 0 to ${SPREAD_MAX}% on notes.` };
      n.fees = f;
      note(n, me, `Set the fees: passport ${moneyWords(f.passport) || 'free'}, market tax ${f.market}%, tariff ${f.tariff}%, notes ${f.spread}%`, now);
      return { ok: true, text: 'The new fees are in force.' };
    }
    case 'pay': {
      if ((stop = needPost('finance'))) return stop;
      const amount = whole(body.amount);
      const who = same(n.emperor, body.name) ? n.emperor : n.citizens.find((c) => same(c, body.name));
      if (!who) return { error: 'The vault pays only citizens of the nation.' };
      if (!(amount > 0)) return { error: 'Pay how much?' };
      const free = freeVault(n);
      if (amount > free) return { error: `The vault has ${moneyWords(free) || 'nothing'} free to spend${reserveOf(n) ? ' (the rest backs the notes)' : ''}.` };
      if (role !== 'emperor' && amount > Math.floor(free * MINISTER_PAY_SHARE)) return { error: `A minister pays out at most ${MINISTER_PAY_SHARE * 100}% of the free vault at a time (${moneyWords(Math.floor(free * MINISTER_PAY_SHARE)) || 'nothing'} now). Larger sums are the Emperor's to pay.` };
      n.vault -= amount;
      n.due[low(who)] = (n.due[low(who)] || 0) + amount;
      note(n, me, `Paid ${moneyWords(amount)} to ${who}${body.why ? `: ${cleanText(String(body.why)).slice(0, 40)}` : ''}`, now);
      return { ok: true, text: `${moneyWords(amount)} is set aside for ${who} to collect.` };
    }
    case 'deal': {
      if ((stop = needPost('finance'))) return stop;
      const other = nationById(s, body.other);
      const rate = whole(body.rate);
      if (!other || other === n) return { error: 'Choose another nation.' };
      if (!other.seat) return { error: `${other.name} has no government to deal with yet.` };
      if (!(rate >= 0 && rate <= TARIFF_MAX)) return { error: `The deal's rate is 0 to ${TARIFF_MAX}%.` };
      if (s.deals.some((d) => (d.a === n.id && d.b === other.id) || (d.a === other.id && d.b === n.id))) return { error: `There is already a deal, or an offer of one, with ${other.name}. End it first.` };
      s.deals.push({ id: s.next++, a: n.id, b: other.id, rate, state: 'asked', at: now });
      note(n, me, `Offered ${other.name} a trade deal at ${rate}%`, now);
      return { ok: true, text: `The offer is with ${other.name}'s Minister of Finance.` };
    }
    case 'deal-answer': {
      if ((stop = needPost('finance'))) return stop;
      const d = s.deals.find((x) => x.id === Number(body.id) && x.state === 'asked' && x.b === n.id);
      if (!d) return { error: 'That offer has gone.' };
      const other = nationById(s, d.a);
      if (body.accept === true) { d.state = 'on'; d.at = now; if (other) note(other, n.name, `Accepted the trade deal at ${d.rate}%`, now); } else s.deals = s.deals.filter((x) => x !== d);
      note(n, me, `${body.accept === true ? 'Signed' : 'Turned down'} a trade deal with ${other?.name || 'a nation'} at ${d.rate}%`, now);
      return { ok: true, text: body.accept === true ? 'The deal is signed.' : 'Offer turned down.' };
    }
    case 'deal-end': {
      if ((stop = needPost('finance'))) return stop;
      const d = s.deals.find((x) => x.id === Number(body.id) && (x.a === n.id || x.b === n.id));
      if (!d) return { error: 'That deal has gone.' };
      s.deals = s.deals.filter((x) => x !== d);
      const other = nationById(s, d.a === n.id ? d.b : d.a);
      if (other) note(other, n.name, 'Ended the trade deal', now);
      note(n, me, `Ended the trade deal with ${other?.name || 'a nation'}`, now);
      return { ok: true, text: 'The deal is ended.' };
    }

    // --- the Minister of the Interior ---
    case 'borders': {
      if ((stop = needPost('interior'))) return stop;
      n.open = body.open === true;
      note(n, me, n.open ? 'Opened the borders: anyone who pays the fee gets a passport' : 'Closed the borders: passports need approval', now);
      return { ok: true, text: n.open ? 'The borders are open.' : 'Passports now need approval.' };
    }
    case 'decide': {
      if ((stop = needPost('interior'))) return stop;
      const ask = n.asks.find((a) => same(a, body.name));
      if (!ask) return { error: 'That request has gone.' };
      n.asks = n.asks.filter((a) => a !== ask);
      if (body.accept === true) n.passed.push(ask);
      note(n, me, `${body.accept === true ? 'Approved' : 'Refused'} a passport for ${ask}`, now);
      return { ok: true, text: body.accept === true ? `${ask} may now pay the fee and take the passport.` : `${ask} was refused.` };
    }
    case 'revoke': {
      if ((stop = needPost('interior'))) return stop;
      const who = n.citizens.find((c) => same(c, body.name));
      if (!who) return { error: 'They hold no passport of this nation.' };
      if (roleOf(n, who) === 'pm' && role !== 'emperor') return { error: 'Only the Emperor can take the Prime Minister\'s passport.' };
      leave(n, who);
      note(n, me, `Took back the passport of ${who}`, now);
      return { ok: true, text: `${who} is no longer a citizen.` };
    }

    // --- anyone ---
    case 'apply': {
      if ((stop = needOffice())) return stop;
      if (!designed(n)) return { error: `${n.name} has no passport of its own yet. Its Emperor must design its flag and passport first.` };
      if (role) return { error: 'You already hold this passport.' };
      if (count >= MAX_PASSPORTS) return { error: `Nobody holds more than ${MAX_PASSPORTS} passports. Give one up first.` };
      if (!n.open) {
        if (n.passed.some((a) => same(a, me))) return { error: 'You are approved already. Pay the fee and take your passport.' };
        if (n.asks.some((a) => same(a, me))) return { error: 'Your request is already with the Minister of the Interior.' };
        if (n.asks.length >= 50) return { error: 'The passport desk has too many requests waiting. Come back later.' };
        n.asks.push(me);
        return { ok: true, text: `Your request is with ${n.name}. You'll be able to take the passport once it is approved.` };
      }
      return grant(n, me, ctx.coins, now);
    }
    case 'take': {
      if (!designed(n)) return { error: `${n.name} has no passport of its own yet.` };
      if (!n.passed.some((a) => same(a, me))) return { error: 'You have no approved passport waiting here.' };
      if (count >= MAX_PASSPORTS) return { error: `Nobody holds more than ${MAX_PASSPORTS} passports. Give one up first.` };
      return grant(n, me, ctx.coins, now);
    }
    // a visa to come onto the land, asked for from anywhere (the nation's embassy desk)
    case 'visa-apply': {
      if (!n.seat) return { error: `${n.name} has no government to give visas yet.` };
      if (role) return { error: 'You hold its passport: you need no visa.' };
      const ban = banOf(s, n, me, ctx.race);
      if (ban) return { error: { player: `${n.name} has banned you from its land.`, race: `${n.name} lets none of your race onto its land.`, nation: `${n.name} lets no holder of your passport onto its land.` }[ban] };
      if (!n.entry.need) return { error: `${n.name} asks no visa: walk on in.` };
      if (!VISAS[body.kind]) return { error: 'Choose a visa.' };
      if (n.visaAsks.some((a) => same(a.name, me))) return { error: 'Your request is already waiting.' };
      const old = visaOf(n, me, now);
      if (old && old.until > now + VISAS.long.days * DAY) return { error: 'Your visa still has more than 30 days left.' };
      const fee = n.entry.fee * VISAS[body.kind].days;
      if ((stop = pay(fee))) return stop;
      const ask = { name: me, race: ctx.race || null, kind: body.kind, purpose: PURPOSES[body.purpose] ? body.purpose : 'visit', paid: fee, at: now };
      if (n.entry.auto) {
        stampNationVisa(n, ask, now);
        n.vault += fee;
        note(n, me, `Took a visa${fee ? ` (fee ${moneyWords(fee)})` : ''}`, now);
        return { ok: true, delta: -fee, text: `Your visa for ${n.name} is stamped: ${VISAS[body.kind].days} day${VISAS[body.kind].days > 1 ? 's' : ''}.` };
      }
      if (n.visaAsks.length >= VISA_ASKS_MAX) return { error: 'The visa desk has too many requests waiting. Come back later.' };
      n.visaAsks.push(ask);
      return { ok: true, delta: -fee, text: `Your request is with ${n.name}. If it is declined, the fee comes back to you here.` };
    }
    case 'renounce': {
      if (role === 'emperor') return { error: 'An Emperor can\'t give up their own nation\'s passport.' };
      if (!role) return { error: 'You hold no passport of this nation.' };
      leave(n, me);
      note(n, me, 'Gave up their passport', now);
      return { ok: true, text: `You gave up the passport of ${n.name}.` };
    }
    case 'give': {
      if ((stop = needOffice())) return stop;
      const amount = whole(body.amount);
      if (!(amount > 0)) return { error: 'Give how much?' };
      if ((stop = pay(amount))) return stop;
      n.vault += amount;
      note(n, me, `Gave ${moneyWords(amount)} to the vault`, now);
      return { ok: true, delta: -amount, text: `${moneyWords(amount)} went into the vault of ${n.name}.` };
    }
    case 'collect': {
      const amount = n.due[low(me)] || 0;
      if (!amount) return { error: 'Nothing is waiting for you.' };
      delete n.due[low(me)];
      return { ok: true, delta: amount, text: `You collected ${moneyWords(amount)} from the vault of ${n.name}.` };
    }
    // notes: bought from and sold back to the Treasury at the minister's value
    // (if the castle has fallen, notes can still be sold back from anywhere)
    case 'buy': case 'sell': {
      if ((body.op === 'buy' || open) && (stop = needOffice())) return stop;
      if (!n.cur) return { error: `${n.name} prints no notes yet.` };
      const k = whole(body.amount);
      if (!(k > 0 && k <= 1e6)) return { error: 'How many notes?' };
      const worth = k * n.cur.value, fee = feeOn(worth, n.fees.spread);
      if (body.op === 'buy') {
        if ((stop = pay(worth + fee))) return stop;
        n.vault += worth + fee;
        n.held[low(me)] = (n.held[low(me)] || 0) + k;
        return { ok: true, delta: -(worth + fee), text: `You bought ${k} ${n.cur.name} for ${moneyWords(worth + fee)}.` };
      }
      if ((n.held[low(me)] || 0) < k) return { error: `You hold only ${n.held[low(me)] || 0} ${n.cur.name}.` };
      takeNotes(n, me, k);
      n.vault -= worth - fee;
      return { ok: true, delta: worth - fee, text: `The Treasury bought back ${k} ${n.cur.name} for ${moneyWords(worth - fee)}.` };
    }
    // one nation's notes for another's, free of charge under a trade deal (at either castle)
    case 'swap': {
      const to = nationById(s, body.to);
      if (!to || to === n) return { error: 'Swap for which nation\'s notes?' };
      if (!n.cur || !to.cur) return { error: 'Both nations must print notes.' };
      if (!dealBetween(s, n.id, to.id)) return { error: `${n.name} and ${to.name} have no trade deal. Sell the notes at one castle and buy at the other.` };
      if (!((open && atSeat(ctx.at, n.seat)) || (to.seat && atSeat(ctx.at, to.seat)))) return { error: `Go to the castle of ${n.name} or of ${to.name} to swap notes.` };
      const k = whole(body.amount);
      if (!(k > 0) || (n.held[low(me)] || 0) < k) return { error: `You hold only ${n.held[low(me)] || 0} ${n.cur.name}.` };
      const worth = k * n.cur.value, got = Math.floor(worth / to.cur.value), change = worth - got * to.cur.value;
      if (!got) return { error: `That is worth less than one ${to.cur.name}.` };
      takeNotes(n, me, k);
      n.vault -= worth;
      to.vault += worth - change;
      to.held[low(me)] = (to.held[low(me)] || 0) + got;
      return { ok: true, delta: change, text: `You swapped ${k} ${n.cur.name} for ${got} ${to.cur.name}${change ? ` and ${moneyWords(change)} in change` : ''}.` };
    }
    default: return { error: 'Do what?' };
  }
}
function takeNotes(n, me, k) {
  n.held[low(me)] -= k;
  if (!n.held[low(me)]) delete n.held[low(me)];
}
function grant(n, me, coins, now) {
  const fee = n.fees.passport;
  if (coins < fee) return { error: `The passport fee is ${moneyWords(fee)}.`, need: fee };
  n.passed = n.passed.filter((a) => !same(a, me));
  n.citizens.push(me);
  n.vault += fee;
  note(n, me, `Took a passport${fee ? ` (fee ${moneyWords(fee)})` : ''}`, now);
  return { ok: true, delta: -fee, text: `You now hold the passport of ${n.name}.` };
}
// Founding a nation: the founder gives up every passport they held, to carry only their own.
// Returns the names of the nations whose passport they gave up.
export function giveUpPassports(s, me, now = Date.now()) {
  const left = [];
  for (const raw of s.nations || []) {
    const n = gov(raw);
    n.asks = n.asks.filter((a) => !same(a, me));
    n.passed = n.passed.filter((a) => !same(a, me));
    if (same(n.emperor, me) || !n.citizens.some((c) => same(c, me))) continue;
    leave(n, me);
    note(n, me, 'Gave up their passport to found a nation of their own', now);
    left.push(n.name);
  }
  return left;
}
function leave(n, who) {
  n.citizens = n.citizens.filter((c) => !same(c, who));
  for (const p of Object.keys(POSTS)) if (same(n.posts[p], who)) delete n.posts[p];
}

// ---------- what one player is shown ----------
// Every nation with what anyone may know of it, and, for the nations whose passport the player
// holds, the inside of the government (the vault and its ledger, the citizens, requests waiting).
export function view(s, me, now = Date.now(), race = null) {
  const names = new Map((s.nations || []).map((n) => [n.id, n.name]));
  return {
    max: MAX_PASSPORTS,
    nations: (s.nations || []).map((raw) => {
      const n = gov(raw), role = roleOf(n, me);
      const out = {
        id: n.id, name: n.name, emperor: n.emperor, role, flag: n.flag || null, cover: n.cover || null, motto: n.motto || '', office: !!n.seat, seat: n.seat ? seatCentre(n.seat) : null,
        posts: { ...n.posts }, citizens: n.citizens.length + 1, open: !!n.open, fees: { ...n.fees },
        cur: n.cur ? { name: n.cur.name, value: n.cur.value } : null,
        notes: n.held[low(me)] || 0, due: n.due[low(me)] || 0,
        asked: n.asks.some((a) => same(a, me)), passed: n.passed.some((a) => same(a, me)),
        entry: { need: n.entry.need, fee: n.entry.fee, auto: n.entry.auto, mine: entryOf(s, n, me, race, now), visa: visaOf(n, me, now), asked: n.visaAsks.some((a) => same(a.name, me)) },
        deals: (s.deals || []).filter((d) => d.a === n.id || d.b === n.id).map((d) => ({ id: d.id, with: names.get(d.a === n.id ? d.b : d.a) || '?', withId: d.a === n.id ? d.b : d.a, rate: d.rate, on: d.state === 'on', mine: d.a === n.id })),
      };
      if (role) {
        out.gov = {
          vault: n.vault, reserve: reserveOf(n), free: freeVault(n), people: [...n.citizens], log: n.log.slice().reverse(),
          range: n.cur ? valueRange(n.cur, now) : null,
          can: { emperor: role === 'emperor', appoint: role === 'emperor' || role === 'pm', finance: may(n, me, 'finance'), interior: may(n, me, 'interior') },
          ...(may(n, me, 'interior') ? { asks: [...n.asks], visaAsks: n.visaAsks.map((a) => ({ ...a })), visas: Object.values(n.visas).filter((v) => v.until > now), bans: { races: [...n.bans.races], nations: [...n.bans.nations], players: [...n.bans.players] } } : {}),
        };
      }
      return out;
    }),
  };
}
