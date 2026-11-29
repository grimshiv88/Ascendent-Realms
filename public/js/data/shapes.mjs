// Shapes you drag out in the Builder View: press where it starts, pull to where it ends, and the
// pieces are laid along its outline on the 4 m grid. Points are in grid units (1 = one cell).
// Lines, boxes and circles follow the drag; the others are centred where you press, with one point
// where you let go.

export const SHAPES = [
  ['one', '✋', 'One at a time'], ['line', '╱', 'Line'], ['square', '▭', 'Square'], ['circle', '◯', 'Circle'],
  ['triangle', '△', 'Triangle'], ['star', '★', 'Star'], ['pentagon', '⬠', 'Pentagon'], ['hexagon', '⬡', 'Hexagon'], ['octagon', '⯃', 'Octagon'],
];
const SIDES = { triangle: 3, pentagon: 5, hexagon: 6, octagon: 8 };
export const MAX_SHAPE = 400; // pieces in one shape

// The outline as a list of points (closed shapes end where they began)
export function outline(kind, a, b) {
  const r = Math.hypot(b.u - a.u, b.v - a.v);
  if (kind === 'line') return [a, b];
  if (kind === 'square') return [a, { u: b.u, v: a.v }, b, { u: a.u, v: b.v }, a];
  const at = Math.atan2(b.v - a.v, b.u - a.u);
  const ring = (n, rad) => Array.from({ length: n + 1 }, (_, i) => {
    const t = at + (i % n) * (2 * Math.PI / n);
    const k = typeof rad === 'function' ? rad(i) : rad;
    return { u: a.u + Math.cos(t) * k, v: a.v + Math.sin(t) * k };
  });
  if (kind === 'circle') return ring(Math.max(8, Math.min(96, Math.round(r * 4))), r);
  if (kind === 'star') return ring(10, (i) => (i % 2 ? r * 0.45 : r));
  return ring(SIDES[kind] || 4, r);
}

// grid steps from one whole point to the next, one axis at a time, keeping close to the straight line
function walk(x, z, tx, tz, step) {
  const sx = Math.sign(tx - x), sz = Math.sign(tz - z), nx = Math.abs(tx - x), nz = Math.abs(tz - z);
  let ix = 0, iz = 0;
  while (ix < nx || iz < nz) {
    // move along whichever axis is further behind the line
    if (iz >= nz || (ix < nx && (ix + 0.5) / nx < (iz + 0.5) / nz)) { step(x, z, sx, 0); x += sx; ix++; } else { step(x, z, 0, sz); z += sz; iz++; }
  }
}

// The spots a shape covers for a piece that goes on `on` ('edge', 'cell' or 'corner').
// edge: { x, z, e } (e 'n' runs along x, 'w' along z); cell and corner: { x, z }.
// `fill`: cells inside a closed shape are covered too (floors and foundations).
export function shapeSpots(kind, a, b, on, fill = false) {
  const pts = outline(kind, a, b);
  const out = new Map();
  const put = (s) => { const k = `${s.x},${s.z},${s.e || ''}`; if (!out.has(k)) out.set(k, s); };
  if (on === 'edge') {
    const c = pts.map((p) => ({ x: Math.round(p.u), z: Math.round(p.v) }));
    for (let i = 1; i < c.length; i++) {
      walk(c[i - 1].x, c[i - 1].z, c[i].x, c[i].z, (x, z, dx, dz) => put(dx ? { x: Math.min(x, x + dx), z, e: 'n' } : { x, z: Math.min(z, z + dz), e: 'w' }));
    }
  } else if (on === 'corner') {
    // posts at the shape's points; along a line or round a circle, one every two cells
    const c = pts.map((p) => ({ x: Math.round(p.u), z: Math.round(p.v) }));
    if (kind === 'line' || kind === 'circle') {
      let n = 0;
      put(c[0]);
      for (let i = 1; i < c.length; i++) walk(c[i - 1].x, c[i - 1].z, c[i].x, c[i].z, (x, z, dx, dz) => { if (++n % 2 === 0) put({ x: x + dx, z: z + dz }); });
    } else for (const p of c) put(p);
  } else {
    const c = pts.map((p) => ({ x: Math.floor(p.u), z: Math.floor(p.v) }));
    put(c[0]);
    for (let i = 1; i < c.length; i++) walk(c[i - 1].x, c[i - 1].z, c[i].x, c[i].z, (x, z, dx, dz) => put({ x: x + dx, z: z + dz }));
    if (fill && kind !== 'line') {
      const xs = pts.map((p) => p.u), zs = pts.map((p) => p.v);
      for (let z = Math.floor(Math.min(...zs)); z <= Math.ceil(Math.max(...zs)); z++) {
        for (let x = Math.floor(Math.min(...xs)); x <= Math.ceil(Math.max(...xs)); x++) if (inside(pts, x + 0.5, z + 0.5)) put({ x, z });
        if (out.size > MAX_SHAPE * 4) break;
      }
    }
  }
  return [...out.values()];
}

// is the point inside the closed outline? (even-odd rule)
function inside(pts, u, v) {
  let k = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i], b = pts[j];
    if ((a.v > v) !== (b.v > v) && u < ((b.u - a.u) * (v - a.v)) / (b.v - a.v) + a.u) k = !k;
  }
  return k;
}
