// Bridges across the canyons and gorges (and any other gap): anyone can build one from where they
// stand to the far side, and everyone can walk over it. A few old stone and timber bridges already
// cross the deep gorges. Shared by the game and the server, so both agree on where a bridge can go,
// what it costs and where its deck is.
import { heightAt, sample, cityFloorAt, safeZoneAt, PLOT } from './world-layout.mjs';
import { BUILDER_SHARE } from './building.mjs';

// `span`: the longest gap it can cross (metres). `perM`: Copper a metre. `sag`: how far the middle
// hangs below a straight line, for each metre of length. `know`: the discovery it needs.
export const BRIDGE_KINDS = {
  rope: { name: 'Rope bridge', span: 80, width: 1.8, perM: 30, sag: 0.035, text: 'Planks hung on ropes. Cheap and quick, and it sways a little.' },
  timber: { name: 'Timber bridge', span: 130, width: 3, perM: 80, sag: 0.008, text: 'A wide wooden deck with rails, on tall wooden legs where the ground is in reach.' },
  stone: { name: 'Stone bridge', span: 200, width: 4, perM: 200, sag: 0, know: 'masonry', text: 'Cut stone with low walls on both sides, on great stone piers. It lasts for ever.' },
};
export const BRIDGE_IDS = Object.keys(BRIDGE_KINDS);
export const MIN_SPAN = 8;       // metres: anything shorter is a step, not a gap
export const MIN_DROP = 6;       // the ground must fall at least this far below the deck somewhere
export const MAX_MINE = 5;       // bridges one player can have standing at once
export const DECK = 0.25;        // the deck stands this far above the ground at each end
export const SEE_BRIDGES = 1500; // drawn this far away

export const bridgeCost = (kind, len, cls) => Math.round(BRIDGE_KINDS[kind].perM * len * (cls === 'builder' ? BUILDER_SHARE : 1));
export const bridgeLength = (b) => Math.hypot(b.x2 - b.x1, b.z2 - b.z1);
// the plots its two ends stand on
export const bridgeEnds = (b) => [[b.x1, b.z1], [b.x2, b.z2]].map(([x, z]) => ({ ix: Math.floor(x / PLOT), iz: Math.floor(z / PLOT) }));

// The deck's height at `t` (0 at the first end, 1 at the other)
export function deckY(b, t) {
  const y1 = b.y1 ?? heightAt(b.x1, b.z1), y2 = b.y2 ?? heightAt(b.x2, b.z2);
  return y1 + (y2 - y1) * t + DECK - BRIDGE_KINDS[b.kind].sag * bridgeLength(b) * 4 * t * (1 - t);
}
// Standing on the bridge at (x, z): the deck's height there, or undefined off it
export function deckAt(b, x, z) {
  const len = bridgeLength(b);
  const ux = (b.x2 - b.x1) / len, uz = (b.z2 - b.z1) / len;
  const dx = x - b.x1, dz = z - b.z1;
  const u = dx * ux + dz * uz, v = dz * ux - dx * uz;
  if (u < 0 || u > len || Math.abs(v) > BRIDGE_KINDS[b.kind].width / 2) return undefined;
  return deckY(b, u / len);
}

// Where the far side is: standing at (x, z) and looking along `heading` (radians, 0 = +z), the ground
// must first fall away and then come back up. Gives the far end ({ x, z }) or null if there is no gap.
export function farSide(x, z, heading, reach = BRIDGE_KINDS.stone.span) {
  const sx = Math.sin(heading), sz = Math.cos(heading);
  const y0 = heightAt(x, z);
  let dropped = false;
  for (let d = 2; d <= reach + 1; d += 1) {
    const g = heightAt(x + sx * d, z + sz * d);
    if (!dropped) { if (g < y0 - MIN_DROP) dropped = true; else if (d > 12) return null; continue; } // (the edge must be close in front of you)
    if (g >= y0 - 2.5) {
      // step on a little, onto firm ground
      const e = d + 1;
      return { x: x + sx * e, z: z + sz * e };
    }
  }
  return null;
}

// Can a bridge of this kind go from (x1, z1) to (x2, z2)? `known`: discoveries; `cls`: class (for
// the Builder's price). Gives { bridge, cost, len } or { error }. (Whose land the ends are on is
// checked by the server and the preview: see `endsFree`.)
export function planBridge({ kind, x1, z1, x2, z2 }, { cls = null, known = [] } = {}) {
  const k = BRIDGE_KINDS[kind];
  if (!k) return { error: 'Choose a kind of bridge.' };
  if (![x1, z1, x2, z2].every(Number.isFinite)) return { error: 'Choose where the bridge goes.' };
  if (k.know && !known.includes(k.know)) return { error: `You need to discover ${k.know === 'masonry' ? 'Stone cutting' : k.know} first.` };
  const len = Math.hypot(x2 - x1, z2 - z1);
  if (len < MIN_SPAN) return { error: 'That gap is too small for a bridge. Just jump it!' };
  if (len > k.span) return { error: `Too far: a ${k.name} reaches at most ${k.span} m (this gap is ${Math.round(len)} m).` };
  const s = {};
  for (const [x, z] of [[x1, z1], [x2, z2]]) {
    sample(x, z, s);
    if (s.h < s.water + 0.3) return { error: 'Each end needs dry ground.' };
    if (cityFloorAt(x, z, -40) || safeZoneAt(x, z)) return { error: 'Not in a town: the town builds its own bridges.' };
  }
  const b = { kind, x1, z1, x2, z2, y1: Math.round(heightAt(x1, z1) * 100) / 100, y2: Math.round(heightAt(x2, z2) * 100) / 100 };
  if (Math.abs(b.y1 - b.y2) > Math.max(3, len * 0.12)) return { error: 'The two sides are too far apart in height. Find a spot where they are level.' };
  let drop = 0;
  const n = Math.ceil(len / 2);
  for (let i = 1; i < n; i++) {
    const t = i / n, d = t * len;
    const g = heightAt(x1 + (x2 - x1) * t, z1 + (z2 - z1) * t), y = deckY(b, t);
    if (d > 2.5 && len - d > 2.5 && g > y - 0.4) return { error: 'The ground rises in the way. Aim straight across the gap.' };
    drop = Math.max(drop, y - g);
  }
  if (drop < MIN_DROP) return { error: 'There is no gap here to bridge.' };
  return { bridge: b, cost: bridgeCost(kind, len, cls), len };
}
// Are both ends on land that is free to build on: nobody's, or the builder's own? `ownerOf(ix, iz)`
// gives a plot's owner (an id or name), or null.
export function endsFree(b, me, ownerOf) {
  for (const p of bridgeEnds(b)) { const o = ownerOf(p.ix, p.iz); if (o != null && o !== me) return false; }
  return true;
}

// The old bridges that already cross the deep gorges: one near each village of the Heartland that
// has a gorge within reach, and others near the canyon caves of Sunscar and the Warrens (found once
// by a search for the narrowest crossing): [x1, z1, x2, z2, kind]
const OLD = [
  [14169.7, 6903.9, 14268.2, 6921.3, 'timber'], [19588.6, -14219.3, 19699.5, -14259.7, 'stone'], [-238938.9, -15679.9, -238905, -15586.9, 'timber'],
  [-18093.7, -16330.3, -18016.6, -16302.2, 'timber'], [13104.4, -22763.5, 13157.4, -22855.3, 'timber'], [-32289.7, -23226.7, -32177.1, -23161.7, 'stone'],
  [-45905.4, -29256.3, -45796.4, -29256.3, 'timber'], [-26248.8, -39443.9, -26148.4, -39426.2, 'timber'], [-35203.2, -61577.8, -35128, -61550.4, 'timber'],
  [-59728.8, 8613.9, -59655.2, 8656.4, 'timber'], [-60134.2, -9742.4, -60081.5, -9679.5, 'timber'], [-78902.5, 9547.8, -78826.7, 9561.2, 'timber'],
  [-208598.9, 147765.6, -208580.7, 147662.1, 'timber'], [-191412.8, 165062.8, -191292.4, 164993.3, 'stone'], [-221496, 150454, -221496, 150580, 'stone'],
  [-131341.2, 126826.6, -131231.2, 126786.6, 'stone'], [-174573.4, 160893.5, -174481.5, 161003.1, 'stone'], [-219746.6, -112372.2, -219701.8, -112249.1, 'stone'],
  [-199959.6, 23727.5, -199959.6, 23844.5, 'stone'], [-242910.5, 24056.2, -242910.5, 24162.2, 'timber'], [-186582.7, 171489, -186553.6, 171409.1, 'timber'],
  [-163319.2, 118587.5, -163215.8, 118500.7, 'stone'], [-151008, 124061.6, -150952.5, 123965.4, 'stone'], [-226773.3, 158591.6, -226677.3, 158591.6, 'timber'],
  [-159351.1, 160894.3, -159285.6, 160972.4, 'timber'], [-217613.5, 132058.7, -217529.9, 132158.3, 'stone'], [-183514.1, 131453, -183431.3, 131467.5, 'timber'],
  [-127602.6, 127324.8, -127473.6, 127324.8, 'stone'], [-204097.1, 166345.6, -204022.6, 166388.6, 'timber'], [-188005.4, 158234.2, -187961.7, 158286.2, 'timber'],
  [-261755.9, -24378.4, -261720, -24477, 'timber'], [-218593.6, -42594.9, -218507.1, -42667.6, 'stone'], [-212665.9, -37363.1, -212577.9, -37363.1, 'timber'],
  [-192377.4, 4663.7, -192377.4, 4817.7, 'stone'], [-179973.2, -40258.9, -179869.8, -40277.2, 'timber'],
];
export const OLD_BRIDGES = OLD.map(([x1, z1, x2, z2, kind], i) => ({ id: `old${i}`, old: true, kind, x1, z1, x2, z2, y1: heightAt(x1, z1), y2: heightAt(x2, z2) }));
