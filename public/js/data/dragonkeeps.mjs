// The Dragon Keeps (world/hatchery.js): the small castle each dragon and wyvern keeps its eggs in, down
// on low, flat, dry ground at the foot of its mountain (Mohammed, 2026-12-01: "why is the nest way up
// here"), 0.5 to 1.5 km from its lair, never in a town. The spots were worked out once from the land
// (lowest and flattest ground, nearer is better: see the note below) and are the same for everyone.
// The ground under each keep and its yard (4 x 4 plots, 80 m, round its middle) is levelled for good.
//   lair id: [x, z, ground height, the angle its gateway faces (toward the lair)] (the notes: how far out, and how
//  much the ground rose across it before it was levelled)
// (to work them out again after the land changes: for every lair with eggs, try every 100 m from
//  500 to 1,500 m out at 32 angles, snapped to a plot corner, skipping water, levelled plots,
//  anywhere within 600 m of a place and 150 m of a cave mouth; score = height + rise over 40 m x 40 + distance x 0.15; lowest wins)
import { PLOT, addFixedFlats, isFixedPlot } from './world-layout.mjs';

export const KEEP_SPOTS = {
  volcano0: [-38500, -164000, 1309.9, -1.571], // 1500 m out, 10.9 m rise
  volcano1: [43500, -170000, 1309.9, -1.571], // 1500 m out, 10.9 m rise
  volcano2: [1500, -148000, 1309.9, -1.571], // 1500 m out, 10.9 m rise
  firepeak0: [16000, -146480, 512.2, 1.768], // 1500 m out, 9.6 m rise
  firepeak1: [-20540, -177080, 574.4, 2.541], // 1000 m out, 3.7 m rise
  firepeak2: [-29080, -152580, 541.6, -1.574], // 1400 m out, 7.2 m rise
  firepeak3: [65640, -157480, 501, -2.954], // 1100 m out, 7 m rise
  firepeak4: [53220, -180940, 430.4, 0.2], // 1400 m out, 2.5 m rise
  firepeak5: [79240, -166700, 937.9, -2.558], // 700 m out, 4.1 m rise
  firepeak6: [-98680, -165280, 898.5, 2.946], // 1300 m out, 7.5 m rise
  ice0: [-255580, -159640, 245.9, -0.003], // 1500 m out, 1.6 m rise
  ice1: [-233420, -171960, 310.2, 2.561], // 1200 m out, 1.6 m rise
  ice2: [-271000, -151140, 277.2, -0.984], // 1200 m out, 2.7 m rise
  ice3: [-254700, -188920, 258.3, 0.387], // 1000 m out, 1.8 m rise
  ice4: [-208340, -176620, 328.5, -0.794], // 800 m out, 2.4 m rise
  stone0: [54880, -56080, 521.3, -2.159], // 1300 m out, 13.1 m rise
  stone1: [88640, -5720, 307.2, -2.548], // 1500 m out, 12.9 m rise
  stone2: [82360, -31420, 404.2, -2.95], // 1100 m out, 8.5 m rise
  stone3: [94700, -59320, 239.6, 0.389], // 1500 m out, 11.4 m rise
  stone4: [70200, -49640, 559, 2.16], // 1500 m out, 3.3 m rise
  stone5: [72280, -3500, 240, -2.552], // 1400 m out, 10.1 m rise
};

// level the ground under every keep (once)
let levelled = false;
export function levelKeeps() {
  if (levelled) return;
  levelled = true;
  const flats = [];
  for (const [x, z, y] of Object.values(KEEP_SPOTS)) {
    const ix = Math.round(x / PLOT), iz = Math.round(z / PLOT);
    // (4 x 4 plots: the keep and a cleared yard round it, free of trees and rocks)
    for (let a = ix - 2; a <= ix + 1; a++) for (let b = iz - 2; b <= iz + 1; b++) if (!isFixedPlot(a, b)) flats.push({ ix: a, iz: b, flat: y });
  }
  addFixedFlats(flats);
}
export const keepOf = (lairId) => { const s = KEEP_SPOTS[lairId]; return s ? { x: s[0], z: s[1], y: s[2], gate: s[3] } : null; };
// Is (x, z) inside a Dragon Keep's walls (or within `pad` m of them)? Monsters and animals keep out of it
// (world/creatures.js), as they do a portal's hall. (KEEP_R: half its width, corner towers included)
export const KEEP_R = 16;
export function inDragonKeep(x, z, pad = 0.6) {
  for (const [kx, kz] of Object.values(KEEP_SPOTS)) if (Math.abs(x - kx) < KEEP_R + pad && Math.abs(z - kz) < KEEP_R + pad) return true;
  return false;
}
