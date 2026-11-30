// A skipper's course across the sea: from where a boat lies to a harbour, keeping to water deep
// enough for her (and, for a Rowboat, near enough to the shore). The sea is searched on a grid of
// 1 km squares (A*), a few thousand squares at a time so the game never stalls while he plots it.
import { BOATS, PIER, seaAt, harbourPoint, harbourPlan, berthSlot } from './boats.mjs';
import { WORLD_BOUNDS as W } from './world-layout.mjs';

const CELL = 1000;                    // metres a square
const COLS = Math.ceil((W.maxX - W.minX) / CELL), ROWS = Math.ceil((W.maxZ - W.minZ) / CELL);
const MAX_LOOK = 400000;              // squares looked at before he gives up ("no way by sea")
const OUT = 170;                      // how far out to sea from a harbour's quay the open water starts (m)
const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];

// which squares a boat of each kind can sail through (0 unknown, 1 open water near land, 3 open water
// far out, 2 not): kept for the whole game, since the sea doesn't change. He keeps well out to sea
// where he can, where she goes fastest (a square near land costs more to cross).
const FAR = 1500, NEAR_COST = 1.6;
const known = {};
const sea = {};
function openFor(id) {
  if (!known[id]) known[id] = new Uint8Array(COLS * ROWS);
  const k = known[id], B = BOATS[id];
  return (i) => {
    if (!k[i]) {
      const x = W.minX + ((i % COLS) + 0.5) * CELL, z = W.minZ + (Math.floor(i / COLS) + 0.5) * CELL;
      seaAt(x, z, sea);
      k[i] = sea.depth >= B.draft + 0.8 && (!B.shore || sea.open < B.shore) ? (sea.open >= FAR ? 3 : 1) : 2;
    }
    return k[i] !== 2;
  };
}
const costOf = (id, i) => (known[id][i] === 3 ? 1 : NEAR_COST);
// a square found blocked while sailing (a spit of land the 1 km grid missed): never tried again
export function markBlocked(id, x, z) {
  const i = cellOf(x, z);
  if (i < 0) return;
  openFor(id);
  known[id][i] = 2;
}
const cellOf = (x, z) => {
  const c = Math.floor((x - W.minX) / CELL), r = Math.floor((z - W.minZ) / CELL);
  return c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c;
};
const centre = (i) => ({ x: W.minX + ((i % COLS) + 0.5) * CELL, z: W.minZ + (Math.floor(i / COLS) + 0.5) * CELL });
// the nearest open square to (x, z), within a few km
function nearestOpen(open, x, z) {
  const c0 = Math.floor((x - W.minX) / CELL), r0 = Math.floor((z - W.minZ) / CELL);
  for (let ring = 0; ring <= 4; ring++) {
    let best = -1, bd = Infinity;
    for (let dr = -ring; dr <= ring; dr++) for (let dc = -ring; dc <= ring; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
      const c = c0 + dc, r = r0 + dr;
      if (c < 0 || r < 0 || c >= COLS || r >= ROWS) continue;
      const i = r * COLS + c, p = centre(i), d = Math.hypot(p.x - x, p.z - z);
      if (d < bd && open(i)) { bd = d; best = i; }
    }
    if (best >= 0) return best;
  }
  return -1;
}

// the way out of a harbour from where she lies in it: round the end of the long pier if she is
// inside its T, then straight out to sea
function wayOut(h, x, z) {
  let { u, v } = harbourPlan(h, x, z);
  const pts = [];
  if (Math.abs(u) < PIER.head / 2 + 8 && v < PIER.v1 + PIER.headW + 6) { u = (u < 0 ? -1 : 1) * (PIER.head / 2 + 12); pts.push(harbourPoint(h, u, v)); }
  pts.push(harbourPoint(h, u, Math.max(v, OUT)));
  return pts;
}

// Plot a course for boat `id` from (x, z) to harbour `h`: to her berth in its marina, or to `berth`
// ({ x, z }) if she has none there. Gives a planner: call step() each frame until it answers 'done'
// (its `points` then hold the course: [{ x, z }], the last her berth) or 'none' (no way by sea).
// `leaving`: the harbour she lies in now, if she does (she first sails out of it).
export function planCourse(id, x, z, h, { leaving = null, berth = null } = {}) {
  const open = openFor(id);
  const slot = berth || berthSlot(h, id);
  const tail = [...wayOut(h, slot.x, slot.z).reverse(), { x: slot.x, z: slot.z }], mouth = tail[0];
  const head = [];
  if (leaving) { head.push(...wayOut(leaving, x, z)); ({ x, z } = head[head.length - 1]); }
  const a = nearestOpen(open, x, z), b = nearestOpen(open, mouth.x, mouth.z);
  const plan = { state: a < 0 || b < 0 ? 'none' : 'busy', points: null };
  if (plan.state === 'none') { plan.step = () => 'none'; return plan; }
  const goal = centre(b);
  const hOf = (i) => { const p = centre(i), dx = Math.abs(p.x - goal.x) / CELL, dz = Math.abs(p.z - goal.z) / CELL; return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz); };
  const g = new Map([[a, 0]]), came = new Map(), shut = new Set();
  // a small binary heap of [f, i]
  const heap = [[hOf(a), a]];
  const push = (n) => { heap.push(n); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = k * 2 + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  let looked = 0;
  plan.step = (budget = 3000) => {
    if (plan.state !== 'busy') return plan.state;
    for (let n = 0; n < budget; n++) {
      if (!heap.length || looked > MAX_LOOK) { plan.state = 'none'; return 'none'; }
      const [, i] = pop();
      if (shut.has(i)) continue;
      shut.add(i); looked++;
      if (i === b) {
        const cells = [];
        for (let k = i; k !== undefined; k = came.get(k)) cells.push(k);
        cells.reverse();
        // keep only the turns of the course (where it changes direction)
        const pts = [];
        for (let k = 0; k < cells.length; k++) {
          const prev = cells[k - 1], next = cells[k + 1];
          if (prev === undefined || next === undefined || next - cells[k] !== cells[k] - prev) pts.push(centre(cells[k]));
        }
        plan.points = [...head, ...pts, ...tail];
        plan.state = 'done';
        return 'done';
      }
      const c = i % COLS, r = Math.floor(i / COLS), gi = g.get(i);
      for (const [dc, dr, cost] of STEPS) {
        const nc = c + dc, nr = r + dr;
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
        const j = nr * COLS + nc;
        if (shut.has(j) || !open(j)) continue;
        // (no cutting a corner of land diagonally)
        if (dc && dr && (!open(r * COLS + nc) || !open(nr * COLS + c))) continue;
        const ng = gi + cost * costOf(id, j);
        if (ng < (g.get(j) ?? Infinity)) { g.set(j, ng); came.set(j, i); push([ng + hOf(j), j]); }
      }
    }
    return 'busy';
  };
  return plan;
}
