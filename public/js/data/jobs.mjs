// Jobs: paid work in a great city for those who would rather not run a shop of their own. Every
// great city has a Job Office on the market row of the Common Quarter; at its counter you apply
// for the job that fits your class, see the day's work order, hand in your work and are paid.
//   - One job at a time, in one city. Children do not work.
//   - Each day of the realm the employer posts a work order (a shift): a few tasks. Makers hand in
//     what they made at the office; the City Watch is paid for monsters defeated near the city.
//   - Wages are far better than a shop pays (PAY_SHARE of the price, not 40%), and are paid in
//     full the moment the work is handed in: no fees, nothing held back.
//   - Finishing the whole order earns a bonus and EXP, and counts towards promotion.
//   - A job is also a pass into the Common Quarter, where the work is (see citypass.mjs).
// Shared by the game and the server.
import { ITEMS, isGear } from './items.mjs';
import { qualityOf } from './forging.mjs';

export const JOB_OFFICE_ID = 'job_office';
export const JOB_OFFICE_NAME = 'Job Office';
export const PAY_SHARE = 0.8;        // of an item's price, for goods handed in
export const WATCH_REACH = 1200;     // metres from the city's middle that count as its watch
export const WATCH_BELOW = 10;       // monsters this far under your level (or stronger) count
// promotions: [days of work finished, title, pay]
export const JOB_RANKS = [[0, 'Apprentice', 1], [5, 'Journeyman', 1.1], [20, 'Master', 1.2]];
export const jobRank = (shifts) => [...JOB_RANKS].reverse().find(([n]) => (shifts || 0) >= n);

// A task is one of:
//   { item, n: [fewest, most], labour, lvl }  hand in that many of an item (labour: Copper on top
//                                             of PAY_SHARE of its price; lvl: from this level)
//   { forged: 'weapon' | 'armour', n }        hand in pieces you forged yourself, of any kind
//   { kills: [fewest, most] }                 defeat monsters near the city
export const JOBS = {
  smith: { name: "Smith's Hand", at: 'the City Smithy', icon: '⚒️', classes: ['blacksmith'],
    text: 'Forge for the city\'s smith. Hand in pieces you forged yourself (a finer piece pays more) and Steel Ingots.',
    tasks: [{ forged: 'weapon', n: [1, 2] }, { forged: 'armour', n: [1, 2] }, { item: 'steel_ingot', n: [3, 6], labour: 6 }] },
  brewer: { name: 'Brewer', at: 'the Medicine Shop', icon: '🧪', classes: ['potion_maker'],
    text: 'Mix for the city\'s medicine shop and hand in what it asks for.',
    tasks: [{ item: 'potion', n: [2, 4], labour: 6 }, { item: 'sp_potion', n: [2, 4], labour: 6 }, { item: 'calm_draught', n: [1, 3], labour: 6, lvl: 5 },
      { item: 'swift_potion', n: [1, 3], labour: 8, lvl: 10 }, { item: 'strength_potion', n: [1, 3], labour: 8, lvl: 10 }, { item: 'stone_potion', n: [1, 3], labour: 8, lvl: 10 },
      { item: 'big_potion', n: [1, 3], labour: 12, lvl: 20 }] },
  grower: { name: 'Grower', at: 'the Charging Hall', icon: '🌾', classes: ['farmer'],
    text: 'Grow fuel and gather cells for the city\'s charging halls. Hand in fuel plants from your beds and drained cells from your hunts.',
    tasks: [{ item: 'carrot', n: [6, 12], labour: 5 }, { item: 'potato', n: [6, 12], labour: 5 }, { item: 'onion', n: [6, 12], labour: 5 }, { item: 'cabbage', n: [5, 10], labour: 5 },
      { item: 'lettuce', n: [6, 12], labour: 5 }, { item: 'turnip', n: [6, 12], labour: 5 }, { item: 'pumpkin', n: [3, 6], labour: 8 }, { item: 'grain', n: [8, 16], labour: 3 },
      { item: 'raw_poultry', n: [2, 5], labour: 8, lvl: 5 }, { item: 'raw_mutton', n: [2, 4], labour: 10, lvl: 10 }, { item: 'raw_beef', n: [2, 4], labour: 12, lvl: 15 }] },
  timber: { name: 'Works Hand', at: 'the City Works', icon: '🪚', classes: ['builder'],
    text: 'The City Works keeps the walls, roofs and bridges mended. Fell timber and bring it in.',
    tasks: [{ item: 'log', n: [8, 16], labour: 5 }, { item: 'firewood', n: [8, 16], labour: 5 }, { item: 'reed', n: [6, 12], labour: 5 }] },
  buyer: { name: 'Buyer', at: 'the Market Row', icon: '⚖️', classes: ['businessman'],
    text: 'Find the goods the city\'s shops are short of (from hunters, miners and other traders) and bring them in.',
    tasks: [{ item: 'monster_hide', n: [3, 6], labour: 3 }, { item: 'monster_bone', n: [3, 6], labour: 3 }, { item: 'animal_hide', n: [3, 6], labour: 3 }, { item: 'copper_ore', n: [5, 10], labour: 2 },
      { item: 'iron_ore', n: [4, 8], labour: 4 }, { item: 'crystal_shard', n: [2, 5], labour: 6, lvl: 10 }, { item: 'silver_ore', n: [2, 5], labour: 8, lvl: 15 },
      { item: 'gold_ore', n: [1, 3], labour: 25, lvl: 25 }, { item: 'emerald', n: [1, 2], labour: 20, lvl: 30 }] },
  infirmary: { name: 'Infirmary Healer', at: 'the Infirmary', icon: '🩹', classes: ['healer'],
    text: 'The city\'s sick and wounded need remedies. Gather herbs and bring them in with teas and remedies.',
    tasks: [{ item: 'herb', n: [3, 6], labour: 5 }, { item: 'herbal_tea', n: [3, 6], labour: 5 }, { item: 'mint_tea', n: [2, 4], labour: 4 }, { item: 'potion', n: [1, 3], labour: 8, lvl: 5 }] },
  watch: { name: 'Watch Guard', at: 'the City Watch', icon: '🛡️', classes: ['swordsman', 'tank', 'assassin', 'mage'],
    text: `Keep the roads and fields round the city safe. You are paid for every monster you defeat within ${WATCH_REACH} m of the city (none more than ${WATCH_BELOW} levels below you).`,
    tasks: [{ kills: [8, 14] }] },
};
export const jobForClass = (cls) => Object.keys(JOBS).find((id) => JOBS[id].classes.includes(cls)) || null;
// the job a character holds, if it still fits them (a new class or a rebirth ends it)
export const jobOf = (c) => (c?.job && !c.child && JOBS[c.job.id]?.classes.includes(c.cls) ? c.job : null);

// a little seeded random, so a day's order is the same every time it is worked out
function seeded(seed) {
  let s = 0;
  for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const SHIFT_TASKS = 3;

// The day's work order of a job { id, city, day, lv, shifts }: up to three tasks, each
// { item | forged | kills, need, wage (Copper for one), name }. `lv` is the worker's level when the
// day began, so the order does not change under them.
export function shiftTasks(job) {
  const J = JOBS[job.id];
  const rnd = seeded(`${job.id}:${job.city}:${job.day}`);
  const pay = jobRank(job.shifts)[2];
  const pool = J.tasks.filter((t) => (t.lvl || 1) <= job.lv && (!t.item || ITEMS[t.item]));
  const picked = [];
  while (picked.length < SHIFT_TASKS && pool.length) picked.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
  const more = 1 + Math.min(1, job.lv / 100); // bigger orders for seasoned hands (up to double)
  return picked.map((t) => {
    const [lo, hi] = t.kills || t.n;
    const need = Math.round((lo + Math.floor(rnd() * (hi - lo + 1))) * (t.forged ? 1 : more));
    if (t.kills) return { kills: true, need, wage: Math.round((4 + job.lv * 1.5) * pay), name: 'Monsters defeated near the city' };
    if (t.forged) return { forged: t.forged, need, wage: 0, name: t.forged === 'weapon' ? 'Weapons you forged' : 'Armour you forged' };
    return { item: t.item, need, wage: Math.round((Math.round(ITEMS[t.item].price * PAY_SHARE) + t.labour) * pay), name: ITEMS[t.item].name };
  });
}
// what a forged piece (a bag entry) pays; 0 if the smithy won't take it for this task. Only plain
// pieces are taken: one you upgraded, coated or set Skill Stones in is yours to keep.
export function forgedWage(entry, task, job, smithName) {
  const it = ITEMS[entry?.id];
  if (!it || !isGear(it) || !entry.by || entry.by !== smithName || entry.plus || entry.coat || entry.skills?.length) return 0;
  if ((task.forged === 'weapon') !== (it.kind === 'weapon')) return 0;
  return Math.round(it.price * qualityOf(entry.q).mult * PAY_SHARE * jobRank(job.shifts)[2]);
}
// the bonus for finishing a whole day's order
export const shiftBonus = (job) => Math.round((20 + job.lv * 6) * jobRank(job.shifts)[2]);
export const SHIFT_EXP = 0.15; // of the EXP your level needs
export const shiftDone = (job) => shiftTasks(job).every((t, i) => (job.done[i] || 0) >= t.need);
// a new day's order
export function startShift(job, level, day) {
  job.day = day; job.lv = Math.max(1, Math.floor(level)); job.bonus = false;
  job.done = shiftTasks(job).map(() => 0);
  return job;
}
export const newJob = (id, city, level, day) => startShift({ id, city, shifts: 0, owed: 0 }, level, day);

// A job as saved, made safe (c is the character it belongs to); null if there is none
export function cleanJob(p, c) {
  const J = JOBS[p?.id];
  if (!J || !J.classes.includes(c.cls) || c.child) return null;
  const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
  const day = int(p.day, 0, 1e9), lv = int(p.lv, 1, 100000), shifts = int(p.shifts ?? 0, 0, 1e6), owed = int(p.owed ?? 0, 0, 1e9);
  if (typeof p.city !== 'string' || !p.city || p.city.length > 32 || [day, lv, shifts, owed].includes(null)) return null;
  const job = { id: p.id, city: p.city, day, lv, shifts, owed, bonus: p.bonus === true };
  job.done = shiftTasks(job).map((t, i) => Math.min(t.need, int(p.done?.[i], 0, 10000) ?? 0));
  return job;
}
