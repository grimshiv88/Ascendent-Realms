// Fitting the third-person camera in beside walls (used by world.js; pure, so it can be tested).
//
// The camera sits behind you, on the far side from where you look. Turn your back to a wall and
// look away from it, and the camera's place is in the wall, so it has to come in. It used to come
// straight in towards your head, as close as 0.3 m, which put it inside your head (or the wall)
// and filled the screen with your hair, beard or the planks. Now:
// - the line to the camera is tested as a thin tube (the middle and four sides), not a single
//   line, so the edges of the view don't poke into a wall the middle just misses;
// - the camera keeps CAM_GAP off whatever is in the way, and never goes past it;
// - when there is little room left behind you (less than ROOM), the camera rises up the wall
//   instead and looks over your head, as far as the roof or eaves above let it.
// `cast(from, dir, len)` is camblock's castCam: how far a line goes before a building is in the way.

export const CAM_GAP = 0.35; // (how far the camera keeps off a wall)
export const ROOM = 1.6; // (less room than this behind you: the camera starts to rise)
export const RISE = 1.1; // (how high it rises, at most, with no room at all)
const TUBE = 0.16; // (the tube's radius: about the size of the near edge of the view)

const UP = { x: 0, y: 1, z: 0 };

// How far from `from` along the unit `dir` the camera can go (up to `len`) with the tube clear.
export function roomAlong(from, dir, len, cast) {
  let best = cast(from, dir, len);
  // two sideways directions square to the line
  let rx = dir.z, rz = -dir.x;
  const rl = Math.hypot(rx, rz);
  if (rl < 1e-6) { rx = 1; rz = 0; } else { rx /= rl; rz /= rl; }
  const ux = -dir.y * rz, uy = rz * dir.x - rx * dir.z, uz = dir.y * rx; // (up for the camera: right x dir)
  const o = { x: 0, y: 0, z: 0 };
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    o.x = from.x + (rx * a + ux * b) * TUBE; o.y = from.y + uy * b * TUBE; o.z = from.z + (rz * a + uz * b) * TUBE;
    best = Math.min(best, cast(o, dir, best));
  }
  return best;
}

// The camera's distance behind you along `dir` (it wanted `want`), and how far it rises when a
// wall leaves it little room (zoomed in by your own choice, it doesn't
// rise). `from` is the point the camera looks at (your chest or head).
export function fitCam(from, dir, want, cast) {
  const t = roomAlong(from, dir, want + CAM_GAP, cast);
  if (t >= want + CAM_GAP) return { dist: want, rise: 0, tight: 0 }; // (nothing in the way: no change)
  const dist = Math.max(0, t - CAM_GAP);
  const tight = Math.max(0, 1 - dist / ROOM);
  let rise = 0;
  if (tight > 0) {
    // up from where it would be, as far as a roof or an eave lets it
    const at = { x: from.x + dir.x * dist, y: from.y + dir.y * dist, z: from.z + dir.z * dist };
    const head = cast(at, UP, RISE + CAM_GAP);
    rise = Math.max(0, Math.min(RISE * tight, head - CAM_GAP));
  }
  return { dist, rise, tight };
}

// Riding a big mount (a dragon, a wyvern, a horse): the camera never ends up inside its body or
// wings. The mount is kept as a box in its own space (`lo`..`hi`, see riding.js camFrame), and
// `from` and `dir` are the camera's line in that space (`dir` not made unit length, so `t` is still
// metres in the world). If the camera's place, `len` along the line, is inside the box, it is moved
// back along the same line to where the line comes out of the box, plus `gap`; otherwise `len`.
export const MOUNT_GAP = 0.8;
export function outOfMount(from, dir, len, lo, hi, gap = MOUNT_GAP) {
  const o = [from.x, from.y, from.z], d = [dir.x, dir.y, dir.z];
  let t0 = -Infinity, t1 = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < lo[a] || o[a] > hi[a]) return len; continue; }
    let u = (lo[a] - o[a]) / d[a], v = (hi[a] - o[a]) / d[a];
    if (u > v) { const w = u; u = v; v = w; }
    if (u > t0) t0 = u;
    if (v < t1) t1 = v;
  }
  if (t0 > t1 || len < t0 || len > t1) return len; // (the camera's place is outside it already)
  return t1 + gap;
}
