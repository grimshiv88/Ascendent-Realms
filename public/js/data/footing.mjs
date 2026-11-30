// Where a monster or animal can stand. Nothing that walks may go up or down ground steeper than
// 45° (players climb such cliffs with stamina, see parkour.js CLIFF): a body kept upright on a
// cliff face sinks into the rock. And one that ends up inside rock anyway is moved to the nearest
// open ground. Shared by creatures.js and the tests.
import { sample } from './world-layout.mjs';

export const STEEP = 1.0; // rise per metre (1 = 45°), the same as a cliff you have to climb
export const BAD_STEEP = 1.5; // standing on ground this steep means it is stuck in the rock face
const CELL = 1; // metres: the steepness is worked out once per square metre and kept

// How steep the ground is at (x, z): rise per metre along the steepest way
export function slopeAt(x, z, at = sample, d = 0.5) {
  const o = {};
  const gx = at(x + d, z, o).h - at(x - d, z, o).h;
  const gz = at(x, z + d, o).h - at(x, z - d, o).h;
  return Math.hypot(gx, gz) / (2 * d);
}

// A cache of the steepness, one value per square metre, so the monsters' walking costs almost
// nothing (each new square takes 4 looks at the ground; a monster crosses a few a second).
// `clear()` when the ground changes (going underground, where every cave reuses the same spot).
export function createFooting(at = sample) {
  const cells = new Map();
  return {
    steepAt(x, z) {
      const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = i * 1e7 + j;
      let v = cells.get(k);
      if (v === undefined) {
        if (cells.size > 40000) cells.clear();
        v = slopeAt((i + 0.5) * CELL, (j + 0.5) * CELL, at);
        cells.set(k, v);
      }
      return v;
    },
    clear() { cells.clear(); },
    get size() { return cells.size; },
  };
}

// Can a walker step from ground `here` steep to ground `there` steep? Not onto a cliff, unless it
// is already on one and the step takes it somewhere less steep (so nothing is ever trapped)
export const stepOk = (here, there) => there <= STEEP || there < here;

// The nearest spot round (x, z), ring by ring out to `to` metres, where `ok(x, z)` holds, or null
export function findFree(x, z, ok, { from = 1.5, to = 18, step = 1.5, around = 12 } = {}) {
  for (let r = from; r <= to + 1e-9; r += step) {
    const n = Math.max(around, Math.round(around * r / 6));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r;
      if (ok(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}
