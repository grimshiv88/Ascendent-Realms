// Digging: trenches and holes in your own land. In the Builder View you drag a line over your land,
// choose how deep, and the ground along it is dug out. Draw again over part of it to make that part
// deeper (or shallower: 0 fills it back in), and choose what lies between a shallow part and a deep
// one: a sheer drop, or a proper slope you can walk down.
// The ground is dug at the points of the land's own 4 m grid, so a trench follows the land's shape.
// Shared by the game and the server, so both agree on what is dug and what it costs.
import { PLOT } from './world-layout.mjs';
import { CELL } from './building.mjs';

export const MAX_DEPTH = 20;     // metres
export const MAX_DIG_PATH = 400; // points in one line drawn by hand
export const MAX_DIG = 1500;     // points of ground dug at once
export const SLOPE = 1.5;        // metres down for every 4 m along, on a proper slope
export const DIG_PRICE = 3;      // Copper for each point of ground, for every metre dug out or filled in
export const DIG_EDGES = {
  sheer: { name: 'Sheer drop', text: 'The deep part drops straight down from the shallow part.' },
  slope: { name: 'Slope down', text: 'The ground slopes down from the shallow part to the deep part, so you can walk down.' },
};
const PER = PLOT / CELL; // grid points along a plot
export const pointPlot = (i, j) => ({ ix: Math.floor(i / PER), iz: Math.floor(j / PER) });
const okPoint = (p) => p && Number.isFinite(p.u) && Number.isFinite(p.v) && Math.abs(p.u) < 1e6 && Math.abs(p.v) < 1e6;

// The grid points along a line drawn through `path` (points in grid units, as the Builder View
// gives them); `wide` digs the points either side too
export function digLine(path, wide = false) {
  const out = new Map();
  const put = (i, j) => { const k = `${i},${j}`; if (!out.has(k)) out.set(k, { i, j }); };
  for (let n = 0; n < path.length; n++) {
    const a = path[Math.max(0, n - 1)], b = path[n];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.u - a.u), Math.abs(b.v - a.v)) * 2));
    for (let s = 0; s <= steps; s++) {
      const i = Math.round(a.u + ((b.u - a.u) * s) / steps), j = Math.round(a.v + ((b.v - a.v) * s) / steps);
      if (wide) for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) put(i + di, j + dj);
      else put(i, j);
    }
    if (out.size > MAX_DIG) break;
  }
  return [...out.values()];
}

// The grid points under what is built on the ground storey: they can't be dug from under it
function builtPoints(plots) {
  const out = new Set();
  for (const p of plots.flatMap((q) => q.pieces || [])) {
    if (p.l) continue;
    if (p.e === 'n') { out.add(`${p.x},${p.z}`); out.add(`${p.x + 1},${p.z}`); } else if (p.e === 'w') { out.add(`${p.x},${p.z}`); out.add(`${p.x},${p.z + 1}`); } else {
      for (const [dx, dz] of [[0, 0], [1, 0], [0, 1], [1, 1]]) out.add(`${p.x + dx},${p.z + dz}`);
    }
  }
  return out;
}

// Work out a dig on your plots ([{ ix, iz, pieces, dig }]): `body` is { path, depth, edge, wide }.
// Returns { cost, byPlot: Map("ix,iz" -> the plot's new dig, or null when it is all filled in) } or { error }.
export function planDig(plots, body, cls) {
  const { path, depth, edge = 'sheer', wide = false } = body || {};
  if (!Array.isArray(path) || path.length < 1 || path.length > MAX_DIG_PATH || !path.every(okPoint)) return { error: 'Drag a line over your land where you want to dig.' };
  if (!Number.isInteger(depth) || depth < 0 || depth > MAX_DEPTH) return { error: `Choose a depth from 0 (fill it in) to ${MAX_DEPTH} m.` };
  if (!DIG_EDGES[edge]) return { error: 'Choose a sheer drop or a slope.' };
  const line = digLine(path, !!wide);
  if (line.length > MAX_DIG) return { error: 'That is too much to dig at once. Dig it in parts.' };
  const mine = new Map(plots.map((p) => [`${p.ix},${p.iz}`, p]));
  for (const q of line) { const { ix, iz } = pointPlot(q.i, q.j); if (!mine.has(`${ix},${iz}`)) return { error: 'Dig only on your own land: part of that line is off it.' }; }
  const built = builtPoints(plots);
  if (line.some((q) => built.has(`${q.i},${q.j}`))) return { error: 'Something is built there. Dig around it, or take it down first.' };
  const now = new Map();
  for (const p of plots) for (const [k, d] of Object.entries(p.dig || {})) now.set(k, d);
  const next = new Map(now);
  const onLine = new Set(line.map((q) => `${q.i},${q.j}`));
  for (const k of onLine) next.set(k, depth);
  // a proper slope: the dug ground next to the line climbs (or drops) toward what it was, a little at a time
  if (edge === 'slope') {
    let ring = [...onLine], seen = new Set(onLine);
    for (let step = 1; ring.length && step * SLOPE < MAX_DEPTH; step++) {
      const out = [];
      for (const k of ring) {
        const [i, j] = k.split(',').map(Number);
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = `${i + di},${j + dj}`;
          if (seen.has(n) || !now.has(n)) continue;
          seen.add(n);
          const was = now.get(n), d = was < depth ? Math.max(was, depth - step * SLOPE) : Math.min(was, depth + step * SLOPE);
          if (d !== was) { next.set(n, Math.round(d * 10) / 10); out.push(n); }
        }
      }
      ring = out;
    }
  }
  let metres = 0;
  const touched = new Set();
  for (const [k, d] of next) {
    const was = now.get(k) || 0;
    if (d === was) continue;
    metres += Math.abs(d - was);
    const [i, j] = k.split(',').map(Number);
    const { ix, iz } = pointPlot(i, j);
    touched.add(`${ix},${iz}`);
  }
  if (!touched.size) return { error: depth ? 'It is dug that deep there already.' : 'There is nothing dug there to fill in.' };
  const byPlot = new Map([...touched].map((k) => [k, {}]));
  for (const [k, d] of next) {
    if (!(d > 0)) continue;
    const [i, j] = k.split(',').map(Number);
    const { ix, iz } = pointPlot(i, j);
    const o = byPlot.get(`${ix},${iz}`);
    if (o) o[k] = d;
  }
  for (const [k, dig] of byPlot) if (!Object.keys(dig).length) byPlot.set(k, null);
  const cost = Math.max(1, Math.round(metres * DIG_PRICE * (cls === 'builder' ? 0.5 : 1)));
  return { cost, byPlot, points: line.length };
}

// Keep only well-formed dug points that lie on this plot
export function cleanDig(dig, ix, iz) {
  if (!dig || typeof dig !== 'object') return null;
  const out = {};
  for (const [k, d] of Object.entries(dig)) {
    const m = /^(-?\d+),(-?\d+)$/.exec(k);
    if (!m || !(d > 0 && d <= MAX_DEPTH)) continue;
    const p = pointPlot(Number(m[1]), Number(m[2]));
    if (p.ix === ix && p.iz === iz) out[k] = d;
  }
  return Object.keys(out).length ? out : null;
}
