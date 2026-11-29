// Floors and stairs you can stand on, and that are solid from every side.
//
// A building made of storeys (a Monster Tower, a King's castle, a homeland's hall) hands its floors
// and stairs to solidFloors() and gets back three questions the world asks every frame:
//   floorAt(x, z, reach)       the highest floor or step at (x, z) you could stand on from `reach`
//   blockAt(x, z, feet, head)  is there stone between your feet and your head here? (the side of a
//                              stair, the edge of a floor slab: you can't walk or fly into it)
//   ceilAt(x, z, head)         the underside of the lowest floor or stair above your head (you
//                              can't jump or fly up through it)
// floors: { x0, x1, z0, z1, y, t }  a slab whose top is y, t thick (0.5 m unless said)
// ramps:  { x0, x1, z0, z1, axis, a0, a1, y0, y1, base }  a stair climbing along `axis` ('x' or 'z')
//         from a0 (height y0) to a1 (height y1); it is solid from `base` up to its steps
//         (no base: a flight 0.6 m thick, open underneath)
// All in the building's own coordinates: (cx, F, cz) is its middle on the ground.
export const STEP_UP = 0.85; // the tallest step you walk up without jumping

export function solidFloors(cx, F, cz, edge, floors, ramps, { hard = () => true } = {}) {
  const rampY = (r, lx, lz) => r.y0 + (r.y1 - r.y0) * Math.min(1, Math.max(0, ((r.axis === 'z' ? lz : lx) - r.a0) / (r.a1 - r.a0)));
  const outside = (lx, lz) => lx < -edge || lx > edge || lz < -edge || lz > edge;
  // the slabs that stop you from the side and from below (a ground floor laid on the land doesn't)
  const slabs = floors.filter((f) => hard(f));
  function floorAt(x, z, reach) {
    const lx = x - cx, lz = z - cz;
    if (outside(lx, lz)) return -Infinity;
    const lim = reach - F;
    let best = -Infinity;
    for (const f of floors) if (lx >= f.x0 && lx <= f.x1 && lz >= f.z0 && lz <= f.z1 && f.y <= lim && f.y > best) best = f.y;
    for (const r of ramps) {
      if (lx < r.x0 || lx > r.x1 || lz < r.z0 || lz > r.z1) continue;
      const y = rampY(r, lx, lz);
      if (y <= lim && y > best) best = y;
    }
    return best === -Infinity ? best : F + best;
  }
  function blockAt(x, z, feet, head) {
    const lx = x - cx, lz = z - cz;
    if (outside(lx, lz)) return false;
    const lo = feet - F + STEP_UP, hi = head - F;
    for (const r of ramps) {
      if (lx < r.x0 || lx > r.x1 || lz < r.z0 || lz > r.z1) continue;
      const top = rampY(r, lx, lz);
      if (lo < top && hi > (r.base ?? top - 0.6)) return true;
    }
    for (const f of slabs) if (lx >= f.x0 && lx <= f.x1 && lz >= f.z0 && lz <= f.z1 && lo < f.y && hi > f.y - (f.t ?? 0.5)) return true;
    return false;
  }
  function ceilAt(x, z, head) {
    const lx = x - cx, lz = z - cz;
    if (outside(lx, lz)) return Infinity;
    const h = head - F - 0.05;
    let best = Infinity;
    for (const f of slabs) {
      if (lx < f.x0 || lx > f.x1 || lz < f.z0 || lz > f.z1) continue;
      const under = f.y - (f.t ?? 0.5);
      if (under >= h && under < best) best = under;
    }
    for (const r of ramps) {
      if (lx < r.x0 || lx > r.x1 || lz < r.z0 || lz > r.z1) continue;
      const under = r.base ?? rampY(r, lx, lz) - 0.6;
      if (under >= h && under < best) best = under;
    }
    return best === Infinity ? best : F + best;
  }
  return { floorAt, blockAt, ceilAt };
}
