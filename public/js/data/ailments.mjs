// Ailments: what an element (or a weapon's effect) does to a monster or animal it hits, and how long.
// Shared rules, no drawing (the look is world/ailmentfx.js). The ids are EFFECTS ids (data/items.mjs).
//   - frost: slows; enough frost in a short while freezes it solid (it can't move or strike)
//   - burn, poison, bleed, wither: hurt it every second
//   - soak (Water): slows it a little, and it freezes twice as fast and stays shocked longer
//   - shock (Lightning), quake (Earth), gust (Wind): stun it for a moment
//   - dazzle (Light): half its blows miss
// They meet each other: fire thaws frost and ice, and a soaked foe doesn't catch fire (the water
// steams off instead); water and frost put a burning foe out.
// How strongly it takes hold goes by the level gap (the same step as the fight rule, world/creatures.js):
// a foe far above you shakes it off quickly or not at all, one below you suffers it longer. Bosses
// and chiefs resist half; great beasts and world bosses resist most and are never frozen or
// stunned (they still burn, wither and slow). After a freeze or a stun the
// foe can't be caught by the same again for a few seconds, so it can never be held for ever.
import { EFFECTS } from './items.mjs';

// a great beast's breath: what it does to whatever it hits
export const BREATH_FX = { fire: 'burn', frost: 'frost', storm: 'shock', water: 'soak', cosmic: 'wither' };
export const FREEZE_AT = 3;     // frost (power x strength) to freeze a foe solid
export const FROZEN_SECS = 2.5; // how long it stays frozen (x strength)
const REST = { frozen: 5, shock: 2.5, quake: 4, gust: 3 }; // seconds before the same can take hold again
const FROZEN = { name: 'Frozen', icon: '🧊' };

// 0 an ordinary foe, 1 a boss or chief, 2 a great beast or world boss
export const resistRank = (m) => (m.wb || m.kind?.beast ? 2 : m.boss || m.chief ? 1 : 0);
// how strongly an ailment takes hold: 1 at the same level, less far above you, up to 1.5 below you
export function ailmentScale(you, foe, rank = 0) {
  const step = 10 + (you || 1) * 0.15, gap = ((foe || 1) - (you || 1)) / step;
  const k = gap > 0 ? 1 / (1 + gap) : 1 + Math.min(0.5, -gap * 0.1);
  return k * [1, 0.5, 0.3][rank];
}
const MIN_HOLD = 0.15; // weaker than this and it doesn't take hold at all

// Put ailment `id` on `m` (a monster record: hp, level, boss...). `dmg`: the blow's damage (a
// lasting hurt is a share of it), `power`: how strong the source is, `level`: the attacker's level.
// Gives back words to show over it when something big happens ('Frozen!'), else ''.
export function applyAilment(m, id, { dmg = 0, power = 1, level = 1 } = {}) {
  const fx = EFFECTS[id];
  if (!fx || fx.heal || m.dead) return '';
  const k = ailmentScale(level, m.level, resistRank(m));
  if (k < MIN_HOLD) return '';
  const a = (m.ail ||= {}), rest = (m.ailRest ||= {});
  const long = (secs) => secs * Math.min(1.5, Math.max(0.3, k)); // how long it lasts
  if (id === 'burn') {
    if (a.soak) { delete a.soak; return 'Steam!'; }
    if (a.frozen) m.stun = 0; // (fire thaws the ice at once)
    delete a.frozen; delete a.frost; m.chill = 0;
  }
  if (id === 'soak' || id === 'frost') delete a.burn; // (water and cold put fire out)
  if (fx.dot) {
    const dps = Math.max(1, Math.round(dmg * fx.dot * power)), had = a[id];
    a[id] = { left: long(fx.secs), dps: Math.max(dps, had?.dps || 0), tick: had?.tick ?? 1 };
    return '';
  }
  if (id === 'frost') {
    a.frost = { left: long(fx.secs), slow: fx.slow };
    if (a.frozen || rest.frozen > 0 || resistRank(m) === 2) return '';
    m.chill = (m.chill || 0) + power * k * (a.soak ? 2 : 1);
    if (m.chill < FREEZE_AT) return '';
    m.chill = 0;
    const secs = long(FROZEN_SECS);
    a.frozen = { left: secs };
    m.stun = Math.max(m.stun || 0, secs);
    rest.frozen = secs + REST.frozen;
    return 'Frozen!';
  }
  if (fx.stun) {
    if (rest[id] > 0 || resistRank(m) === 2) return '';
    const secs = long(fx.stun) * (id === 'shock' && a.soak ? 1.6 : 1);
    a[id] = { left: Math.max(secs, fx.secs ? long(fx.secs) : 0), slow: fx.slow };
    m.stun = Math.max(m.stun || 0, secs);
    rest[id] = secs + REST[id];
    return id === 'quake' ? 'Knocked down!' : id === 'gust' ? 'Staggered!' : '';
  }
  const fresh = !a[id];
  a[id] = { left: long(fx.secs), slow: fx.slow };
  return id === 'dazzle' && fresh ? 'Dazzled!' : '';
}

// Each frame: count the ailments down and set how the monster moves (m.slow / m.slowBy, read by
// world/creatures.js) and whether its blows miss (m.miss). Gives back the lasting hurts that land
// this frame as [id, damage] pairs (in `out`), and whether any ailment is left.
export function stepAilments(m, dt, out) {
  const a = m.ail, rest = m.ailRest;
  if (rest) for (const id in rest) if ((rest[id] -= dt) <= 0) delete rest[id];
  if (!a) return false;
  let slow = 1, slowFor = 0, any = false;
  for (const id in a) {
    const s = a[id];
    s.left -= dt;
    if (s.dps) {
      s.tick -= dt;
      if (s.tick <= 0) { s.tick += 1; out.push(id, s.dps); }
    }
    if (s.left <= 0) { delete a[id]; continue; }
    any = true;
    if (s.slow && s.slow < slow) { slow = s.slow; slowFor = Math.max(slowFor, s.left); }
  }
  if (!a.frost) m.chill = 0;
  if (slow < 1) { m.slowBy = slow; m.slow = Math.max(m.slow || 0, slowFor); }
  else if (m.slowBy) { delete m.slowBy; }
  m.miss = a.dazzle ? EFFECTS.dazzle.miss : 0;
  if (!any) { delete m.ail; m.chill = 0; }
  return any || !!(rest && Object.keys(rest).length);
}

// the icons to show over its name tag ('' when none)
export function ailmentIcons(m) {
  let s = '';
  if (m.ail) for (const id in m.ail) {
    if (id === 'frost' && m.ail.frozen) continue;
    s += id === 'frozen' ? FROZEN.icon : EFFECTS[id]?.icon || '';
  }
  return s;
}
