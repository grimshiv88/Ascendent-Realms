// Voice commands: what the player said, turned into an order (see voicecmd.js for the listening).
// Nothing here touches the game; it only reads words.
//
// - "<pet's name> <order>": your dragon (or wyvern, or Galemane) does it. The name is the one you gave
//   it, or simply what it is ("dragon", "wyvern", "galemane"). In a party the name must be said, so
//   talking to your friends never sets it off; alone, a bare order ("attack!", "come back") works too.
// - a skill's or a spell's name: it is used. Alone, the name can be anywhere in what you say
//   ("okay, Fireball!"). In a party the name must be all you say, or come after "cast" or "use".
// - Arabic as spoken in the Emirates works the same way (the words are in voicecmd-ar.mjs):
//   "تنين، اهجم الذيب", "رد", "خلك هني", "كرة نار". English and Arabic can be mixed.
import { cleanText } from './social.mjs';
import { arLetters, arWord, isArabic, ORDERS_AR, WEAK_AR, LEAD_AR, FILLER_AR, KIND_AR, FOES_AR, WORDS_AR, STOP_EN, arSkeleton, enSkeleton } from './voicecmd-ar.mjs';

export const PET_NAME_MAX = 16;

// the orders a pet knows, and the words that mean each (longest phrases are tried first)
export const ORDERS = {
  attack: ['go for', 'get', 'attack', 'kill', 'bite', 'sic', 'charge', 'fight', 'hit', 'strike', 'take down', 'destroy'],
  breathe: ['breathe fire', 'breathe', 'fire', 'burn', 'flame', 'blast', 'frost', 'freeze', 'shock', 'lightning', 'spit fire'],
  back: ['come back', 'come here', 'to me', 'come', 'back', 'return', 'here', 'heel', 'stop', 'leave it', 'enough', 'retreat'],
  stay: ['stay here', 'stay', 'wait', 'sit', 'hold', 'guard'],
  follow: ['follow me', 'follow', 'with me', 'lets go', "let's go"],
};
export const ORDER_HELP = {
  attack: 'goes for the foe you face (or the one you name: "attack the Ashfang")',
  breathe: 'breathes fire, frost or lightning at what you face',
  back: 'stops fighting and comes back to your side (a Galemane or other mount is called over)',
  stay: 'waits where it is until you say "follow"',
  follow: 'follows you again',
};
// the word for each kind of pet, which also works as its name
// (galemane, packling and dunestrider are the mounts; horse, donkey and camel are still heard for them)
export const KIND_WORDS = ['dragon', 'wyvern', 'drake', 'galemane', 'packling', 'dunestrider', 'horse', 'donkey', 'camel', 'hatchling', 'pet', ...KIND_AR];

// what was said, in one plain form: lower case, no marks, and Arabic words without their "ال"
export function normal(text) {
  return arLetters(String(text ?? '').toLowerCase().replace(/[’']/g, '')).replace(/[^a-z0-9À-ɏ\u0621-\u064A\s]/g, ' ')
    .split(/\s+/).filter(Boolean).map(arWord).join(' ');
}
const plain = (list) => new Set(list.map(normal));
const FILLER = plain(['the', 'that', 'this', 'it', 'him', 'her', 'them', 'a', 'an', 'one', 'there', 'over', 'now', 'please', 'go', 'on', 'at', 'my', 'your', 'boy', 'girl', ...FILLER_AR]);
const LEAD = plain(['cast', 'use', 'activate', ...LEAD_AR]);
const WEAK = plain(WEAK_AR);
// every way to say each order, worked out once
const PHRASES = Object.entries(ORDERS).map(([order, list]) => [order, [...list, ...ORDERS_AR[order]].map((p) => normal(p))]);
// a foe named in Arabic, as the English word its name has ("ذيب" -> "wolf")
const FOE_WORD = new Map(Object.entries(FOES_AR).flatMap(([en, ar]) => ar.split(' ').map((w) => [normal(w), en])));

// a name for your pet: letters (Latin or Arabic, and single spaces) only, short, and no bad words
export function cleanPetName(name) {
  const n = arLetters(String(name ?? '')).replace(/[^A-Za-zÀ-ɏ\u0621-\u064A ]/g, '').replace(/\s+/g, ' ').trim().slice(0, PET_NAME_MAX);
  if (n.length < 2) return null;
  if (cleanText(n) !== n) return null; // (a bad word was hidden)
  return n;
}

// how far apart two words are (letters added, dropped or changed)
function edits(a, b) {
  if (a === b) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = t;
    }
  }
  return row[b.length];
}
// a heard word close enough to the word we want (speech recognition spells names its own way).
// An Arabic word may also carry "him/her/them/me" on its end ("اضربه", "لحقني") or "and" in front.
const AR_ENDS = ['ه', 'ها', 'هم', 'ني'];
function near(heard, want) {
  if (heard === want) return true;
  if (isArabic(want)) {
    if (heard.startsWith(want) && AR_ENDS.includes(heard.slice(want.length))) return true;
    if (want.length >= 3 && heard[0] === 'و' && heard.slice(1) === want) return true;
  }
  if (want.length < 5 || Math.abs(heard.length - want.length) > 2) return false;
  const d = edits(heard, want);
  return d <= 1 || (want.length >= 9 && d <= 2);
}

// where the words of `name` appear one after another in `words`: [start, end) or null
function findWords(words, name, from = 0) {
  const n = name.split(' ');
  for (let i = from; i + n.length <= words.length; i++) {
    if (n.every((w, k) => near(words[i + k], w))) return [i, i + n.length];
  }
  // the same name heard split or run together ("fire ball" for Fireball, "powerstrike")
  const want = n.join('');
  for (let i = from; i < words.length; i++) {
    let got = '';
    for (let k = i; k < Math.min(words.length, i + 4); k++) {
      got += words[k];
      if (k > i || n.length > 1) { if (near(got, want)) return [i, k + 1]; }
    }
  }
  return null;
}

// an English name heard in Arabic letters ("فاير بول" for Fireball, "اغنيس" for Ignis): [start, end) or null.
// `exact`: only the very same sounds count (near ones are tried once every name was tried exactly).
const enSkel = new Map(), arSkel = new WeakMap();
function findSounds(words, name, least, exact) {
  if (!enSkel.has(name)) enSkel.set(name, enSkeleton(name));
  const want = enSkel.get(name);
  if (want.length < least) return null;
  if (!arSkel.has(words)) arSkel.set(words, words.map((w) => (isArabic(w) ? arSkeleton(w) : null)));
  const sk = arSkel.get(words);
  for (let i = 0; i < words.length; i++) {
    let got = '';
    for (let k = i; k < Math.min(words.length, i + 4) && sk[k] !== null; k++) {
      got += sk[k];
      if (got === want || (!exact && want.length >= 5 && Math.abs(got.length - want.length) <= 1 && edits(got, want) <= 1)) return [i, k + 1];
      if (got.length > want.length + 1) break;
    }
  }
  return null;
}

function readOrder(words) {
  // the order is the first order word heard; longer phrases win at the same spot. A word people
  // start sentences with ("يالله", "بس") is an order only when no other order was said.
  let best = null;
  for (const [order, phrases] of PHRASES) {
    for (const p of phrases) {
      const at = findWords(words, p);
      if (!at) continue;
      const weak = WEAK.has(p);
      if (!best || (best.weak && !weak) || (best.weak === weak && (at[0] < best.at[0] || (at[0] === best.at[0] && at[1] > best.at[1])))) best = { order, at, weak };
    }
  }
  if (!best) return null;
  // what to go for: the words after the order ("attack the big ashfang" -> "big ashfang"), or none
  const what = words.slice(best.at[1]).filter((w) => !FILLER.has(w)).map((w) => FOE_WORD.get(w) || w).join(' ') || null;
  return { order: best.order, what, start: best.at[0] };
}

// a skill or spell name said in Arabic: each word of its English name has Arabic words that mean it
// (voicecmd-ar.mjs), heard in any order. Returns the places of the words used, or null.
const arPlans = new Map();
function arPlan(name) {
  if (arPlans.has(name)) return arPlans.get(name);
  let plan = [];
  for (const w of name.toLowerCase().replace(/['’]s\b/g, '').replace(/[^a-z ]/g, ' ').split(' ')) {
    if (!w || STOP_EN.has(w)) continue;
    const alts = WORDS_AR[w];
    if (!alts) { plan = null; break; }
    plan.push(alts.split('|').map((a) => a.split('+').map(normal)));
  }
  if (plan && !plan.length) plan = null;
  arPlans.set(name, plan);
  return plan;
}
function findArabicName(words, name) {
  const plan = arPlan(name);
  if (!plan) return null;
  const used = new Set();
  for (const alts of plan) {
    const hit = alts.map((need) => {
      const at = [];
      for (const w of need) {
        const i = words.findIndex((h, j) => !used.has(j) && !at.includes(j) && near(h, w));
        if (i < 0) return null;
        at.push(i);
      }
      return at;
    }).find(Boolean);
    if (!hit) return null;
    hit.forEach((i) => used.add(i));
  }
  return used;
}
const placesOf = (at) => at && new Set(Array.from({ length: at[1] - at[0] }, (_, k) => at[0] + k));
// where a skill or spell name was said: the places of its words, or null. First try: said as it is
// (in English, in Arabic, or its very sounds in Arabic letters); then (loose) sounds that are near.
function findName(words, s, loose) {
  if (loose) return placesOf(findSounds(words, s.name, 5, false));
  return placesOf(findWords(words, s.n) || findSounds(words, s.name, 4, true)) || findArabicName(words, s.name);
}

// Turn what was heard into an order.
// opts: { petNames: ['Ignis', 'dragon'], skills: [{ id, name }], spells: [{ id, name }], party: bool }
// Returns { kind: 'pet', order, what, name } | { kind: 'skill', id, name } | { kind: 'spell', id, name } | null
export function parseCommand(text, opts = {}) {
  const words = normal(text).split(' ').filter(Boolean);
  if (!words.length) return null;
  const party = !!opts.party;
  // 1) a pet called by its name
  const names = [...new Set((opts.petNames || []).map(normal).filter(Boolean))];
  for (const name of names.sort((a, b) => b.length - a.length)) {
    const at = findWords(words, name) || (!isArabic(name) && findSounds(words, name, 3, false));
    if (!at) continue;
    const o = readOrder(words.slice(at[1])) || readOrder(words.slice(0, at[0]));
    if (o) return { kind: 'pet', order: o.order, what: o.what, name };
    // just the name: it comes to you
    if (words.length === at[1] - at[0]) return { kind: 'pet', order: 'back', what: null, name };
  }
  // 2) a skill or a spell, by its name (the longest name heard wins: "Greater Fireball" over "Fireball")
  const all = [...(opts.skills || []).map((s) => ({ ...s, kind: 'skill' })), ...(opts.spells || []).map((s) => ({ ...s, kind: 'spell' }))]
    .map((s) => ({ ...s, n: normal(s.name) })).filter((s) => s.n).sort((a, b) => b.n.length - a.n.length);
  for (const loose of [false, true]) {
    for (const s of all) {
      const at = findName(words, s, loose);
      if (!at) continue;
      if (party) {
        // with friends listening, only the name alone (or "cast X" / "use X" before it) counts
        const first = Math.min(...at);
        const rest = words.map((w, i) => (at.has(i) || FILLER.has(w) ? null : { w, i })).filter(Boolean);
        if (rest.length > 1 || (rest.length === 1 && !(rest[0].i < first && LEAD.has(rest[0].w)))) continue;
      }
      return { kind: s.kind, id: s.id, name: s.name };
    }
  }
  // 3) alone, a bare order at the start of what you said goes to your pet
  if (!party) {
    const o = readOrder(words);
    if (o && words.slice(0, o.start).every((w) => FILLER.has(w) || WEAK.has(w))) return { kind: 'pet', order: o.order, what: o.what, name: null };
  }
  return null;
}
