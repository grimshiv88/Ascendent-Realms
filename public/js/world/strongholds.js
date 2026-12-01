// The far wilds' strongholds (data/sites.mjs): Monster Towers and Monster Camps, built when you come near.
//
// A tower is a great square keep 48 m a side on a stone plinth, `floors` storeys of 14 m each (room
// for the biggest monsters, and for a dragon to walk in at the door), round turrets at its corners
// and an open roof behind battlements. One tall door on the south side. On every floor a broad
// stair runs up along a wall to the floor above (north wall on even floors, south wall on odd
// ones), so the way up zig-zags to the roof, where the Warden waits beside the treasure.
// Floors, stairs and walls are solid from every side (solidfloors.js): you stand on them, and you
// can't walk, jump or fly through them.
// A camp is a ring of hide tents round a big fire, behind a broken stake fence.
import * as THREE from 'three';
import { stoneWallMat, stoneBox } from './city.js';
import { mergeStill } from './merge.js';
import { GlowLight } from './lightpool.js';
import { solidFloors } from './solidfloors.js';
import { heightAt } from '../data/world-layout.mjs';
import { FLOOR_H, siteGround } from '../data/sites.mjs';

const UNIT = new THREE.BoxGeometry(1, 1, 1);
const MATS = new Map();
const cached = (k, make) => { if (!MATS.has(k)) MATS.set(k, make()); return MATS.get(k); };
const plain = (color, r = 0.85, m = 0) => cached(`p${color}${r}${m}`, () => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m }));
const glowing = (color, k = 1.6) => cached(`g${color}${k}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.5 }));

// meshes, solids, floors and stairs, all placed from the site's middle (cx, F, cz)
export function maker(cx, F, cz) {
  const g = new THREE.Group();
  const solids = [], floors = [], ramps = [], lights = [];
  const add = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); return mesh; };
  const B = {
    g, solids, floors, ramps, lights,
    box(mat, x, y, z, w, h, d) {
      const stone = !!mat.map;
      const m = new THREE.Mesh(stone ? stoneBox(w, h, d) : UNIT, mat);
      if (!stone) m.scale.set(w, h, d);
      m.position.set(x, y + h / 2, z);
      return add(m);
    },
    mesh(geo, mat, x, y, z) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return add(m); },
    cyl(mat, x, y, z, r, h, seg = 12, rTop = r) { return B.mesh(new THREE.CylinderGeometry(rTop, r, h, seg), mat, x, y + h / 2, z); },
    cone(mat, x, y, z, r, h, seg = 12) { return B.mesh(new THREE.ConeGeometry(r, h, seg), mat, x, y + h / 2, z); },
    solid(x, z, r, y, h) { solids.push({ x: cx + x, z: cz + z, r, kind: 'wall', built: true, y: F + y, height: h }); },
    solidLine(x0, z0, x1, z1, y, h, r) {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / Math.max(0.5, r * 0.6))); // (close: no body slips in between two)
      for (let i = 0; i <= n; i++) { const t = i / n; B.solid(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, r, y, h); }
    },
    // a solid square-cornered block hw by hd from its middle: rows of circles round its edge, a little
    // proud of it, so its corners stop you as well as its sides
    solidRect(x, z, hw, hd, y, h) {
      const r = 0.6, i = r - 0.15;
      for (const [a, b, c, d] of [[-1, -1, 1, -1], [-1, 1, 1, 1], [-1, -1, -1, 1], [1, -1, 1, 1]]) B.solidLine(x + a * (hw - i), z + b * (hd - i), x + c * (hw - i), z + d * (hd - i), y, h, r);
    },
    // a big round thing (a turret): a ring of small circles and one in the middle (the collision
    // grid only looks one 8 m square around you, so one huge circle could be missed)
    solidDisc(x, z, R, y, h) {
      const n = Math.ceil((Math.PI * 2 * (R - 1.4)) / 1.2); // (1.2 m apart, a little proud of the face)
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; B.solid(x + Math.cos(a) * (R - 1.4), z + Math.sin(a) * (R - 1.4), 1.55, y, h); }
      B.solid(x, z, R - 2.6, y, h);
    },
    floor(x0, x1, z0, z1, y, t = 0.8) { floors.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), y, t }); },
    // a stair of stone steps climbing along `axis` from a0 (height y0) to a1 (height y1), solid
    // from `base` up to its steps; (p0, p1) is how wide it is across
    stair(mat, axis, p0, p1, a0, a1, y0, y1, base = Math.min(y0, y1)) {
      const lo = Math.min(a0, a1), hi = Math.max(a0, a1);
      ramps.push(axis === 'x' ? { x0: lo, x1: hi, z0: p0, z1: p1, axis, a0, a1, y0, y1, base } : { x0: p0, x1: p1, z0: lo, z1: hi, axis, a0, a1, y0, y1, base });
      const n = Math.ceil(Math.abs(y1 - y0) / 0.5);
      for (let i = 0; i < n; i++) {
        const s0 = a0 + ((a1 - a0) * i) / n, s1 = a0 + ((a1 - a0) * (i + 1)) / n;
        const top = Math.max(y0 + ((y1 - y0) * i) / n, y0 + ((y1 - y0) * (i + 1)) / n);
        if (axis === 'x') B.box(mat, (s0 + s1) / 2, base, (p0 + p1) / 2, Math.abs(s1 - s0), top - base, p1 - p0);
        else B.box(mat, (p0 + p1) / 2, base, (s0 + s1) / 2, p1 - p0, top - base, Math.abs(s1 - s0));
      }
    },
    light(x, y, z, color, power = 40, dist = 30) { const l = new GlowLight(color, power, dist, 1.5); l.position.set(x, y, z); lights.push(l); },
  };
  return B;
}

// ---------- the tower ----------
export const TOWER_S = 24; // half its width
const WALL_T = 2, STAIR_W = 6, STAIR_A = 17; // a stair runs from x = -17 to x = +17
const DOOR = 4, DOOR_H = 9; // the doorway: half its width, and its height
const TURRET = 6; // the corner turrets' radius
// where a floor's stair runs (z0..z1): along the north wall on even floors, the south on odd ones
const stairZ = (f) => {
  const inner = TOWER_S - WALL_T;
  return f % 2 === 0 ? [-inner, -inner + STAIR_W] : [inner - STAIR_W, inner];
};

export function buildTower(site) {
  const T = site.theme, N = site.floors, S = TOWER_S, H = FLOOR_H;
  const ground = siteGround(site, S + 4);
  const F = ground.top + 0.3;
  const cx = site.x, cz = site.z;
  const B = maker(cx, F, cz);
  const wallM = stoneWallMat(T.wall), wall2M = stoneWallMat(T.wall2), trimM = plain(T.trim, 0.8), roofM = plain(T.roof, 0.75);
  const glowM = glowing(T.glow, 1.4);
  const inner = S - WALL_T, top = N * H;

  // the plinth it stands on (down into the slope), and broad steps from the ground up to the door
  const P = S + 3, plinthLow = Math.min(-1.5, ground.low - F - 1.5);
  B.box(wall2M, 0, plinthLow, 0, 2 * P, -plinthLow, 2 * P);
  B.box(trimM, 0, -1, 0, 2 * P + 0.6, 0.6, 2 * P + 0.6);
  B.floor(-P, P, -P, P, 0, -plinthLow);
  let steps = 0;
  let outside = heightAt(cx, cz + P + 6) - F;
  if (outside < -0.3) {
    // (measured again where the steps end, so their foot meets the ground there)
    steps = Math.max(4, -outside * 1.8);
    outside = Math.min(-0.3, heightAt(cx, cz + P + steps) - F);
    B.stair(wall2M, 'z', -6, 6, P, P + steps, 0, outside, outside - 1.5);
    // a low stone wall down either side, stepping down with the stair
    const parts = Math.ceil(steps / 3);
    for (let i = 0; i < parts; i++) {
      const y = (outside * i) / parts;
      for (const sx of [-1, 1]) B.box(wallM, sx * 6.6, outside - 1.5, P + ((i + 0.5) * steps) / parts, 1.2, y - outside + 2.7, steps / parts);
    }
    B.solidLine(-6.6, P, -6.6, P + steps, outside, 1.2 - outside, 0.6);
    B.solidLine(6.6, P, 6.6, P + steps, outside, 1.2 - outside, 0.6);
  }

  // the four walls, from the plinth to above the roof (the parapet); the tall door in the south wall
  const wallH = top + 2.4;
  B.box(wallM, 0, 0, -S + WALL_T / 2, 2 * S, wallH, WALL_T);
  for (const sx of [-1, 1]) {
    B.box(wallM, sx * (S + DOOR) / 2, 0, S - WALL_T / 2, S - DOOR, wallH, WALL_T);
    B.box(wallM, sx * (S - WALL_T / 2), 0, 0, WALL_T, wallH, 2 * S - 2 * WALL_T);
  }
  B.box(wallM, 0, DOOR_H, S - WALL_T / 2, 2 * DOOR, wallH - DOOR_H, WALL_T);
  const r = 1, mid = S - WALL_T / 2;
  B.solidLine(-mid, -mid, mid, -mid, 0, wallH, r);
  B.solidLine(-mid, mid, -DOOR - r, mid, 0, wallH, r);
  B.solidLine(DOOR + r, mid, mid, mid, 0, wallH, r);
  B.solidLine(-mid, -mid, -mid, mid, 0, wallH, r);
  B.solidLine(mid, -mid, mid, mid, 0, wallH, r);
  for (const sx of [-1, 1]) B.solidLine(sx * (DOOR + 0.6), mid - 0.4, sx * (DOOR + 0.6), mid + 0.4, 0, wallH, 0.75); // (the jambs' faces, corners and all)
  // the gate: stone jambs, a heavy lintel and a hood over it, a brazier burning either side
  for (const sx of [-1, 1]) {
    B.box(wall2M, sx * (DOOR + 1), 0, S + 0.6, 2, DOOR_H + 1, 1.6);
    B.solidRect(sx * (DOOR + 1), S + 0.6, 1, 0.8, 0, DOOR_H + 1);
    B.cyl(trimM, sx * (DOOR + 4.5), 0, S + 2, 0.5, 2.2, 8, 0.8);
    B.cone(glowM, sx * (DOOR + 4.5), 2.2, S + 2, 0.7, 1.6, 8);
    B.solid(sx * (DOOR + 4.5), S + 2, 0.8, 0, 2.4);
  }
  B.box(trimM, 0, DOOR_H, S + 0.6, 2 * DOOR + 5, 1.4, 1.8);
  B.box(wall2M, 0, DOOR_H + 1.4, S + 0.5, 2 * DOOR + 3, 3, 1.4);
  B.light(0, 5, S + 4, T.glow, 40, 28);
  // buttresses up the walls, a dark band at every floor, and tall glowing windows
  for (const t of [-12, 12]) {
    for (const s of [-1, 1]) {
      B.box(wall2M, t, 0, s * (S + 0.7), 3, wallH * 0.82, 1.4); B.solidRect(t, s * (S + 0.7), 1.5, 0.7, 0, wallH * 0.82);
      B.box(wall2M, s * (S + 0.7), 0, t, 1.4, wallH * 0.82, 3); B.solidRect(s * (S + 0.7), t, 0.7, 1.5, 0, wallH * 0.82);
    }
  }
  for (let f = 1; f <= N; f++) {
    for (const s of [-1, 1]) {
      B.box(trimM, 0, f * H - 0.6, s * (S + 0.1), 2 * S + 0.8, 0.9, 0.5);
      B.box(trimM, s * (S + 0.1), f * H - 0.6, 0, 0.5, 0.9, 2 * S + 0.8);
    }
  }
  for (let f = 0; f < N; f++) {
    for (const t of [-18, -6, 6, 18]) {
      for (const s of [-1, 1]) {
        if (!(f === 0 && s === 1 && Math.abs(t) < 12)) B.box(glowM, t, f * H + 5, s * (S + 0.03), 1.2, 4.5, 0.12);
        B.box(glowM, s * (S + 0.03), f * H + 5, t, 0.12, 4.5, 1.2);
      }
    }
  }

  // the floors (each with a hole over the stair coming up from below), the stairs, and four
  // pillars holding each floor up
  for (let f = 0; f <= N; f++) {
    const y = f * H;
    if (f > 0) {
      const [h0, h1] = stairZ(f - 1);
      // the slab, in three pieces round the hole: the rest of the floor, and either end of the stair
      const rest = h0 < 0 ? [h1, inner] : [-inner, h0];
      B.box(wall2M, 0, y - 0.8, (rest[0] + rest[1]) / 2, 2 * inner, 0.8, rest[1] - rest[0]);
      B.floor(-inner, inner, rest[0], rest[1], y);
      for (const [a, b] of [[-inner, -STAIR_A], [STAIR_A, inner]]) { B.box(wall2M, (a + b) / 2, y - 0.8, (h0 + h1) / 2, b - a, 0.8, h1 - h0); B.floor(a, b, h0, h1, y); }
      // a low wall along the hole, so you don't walk off the edge by chance
      const railZ = h0 < 0 ? h1 + 0.3 : h0 - 0.3;
      B.box(trimM, 0, y, railZ, 2 * STAIR_A - 6, 1.2, 0.5);
      B.solidLine(-STAIR_A + 3, railZ, STAIR_A - 3, railZ, y, 1.2, 0.4);
    }
    if (f < N) {
      // the stair up to the next floor: west to east on even floors, east to west on odd ones
      const [z0, z1] = stairZ(f);
      const [a0, a1] = f % 2 === 0 ? [-STAIR_A, STAIR_A] : [STAIR_A, -STAIR_A];
      B.stair(wall2M, 'x', z0, z1, a0, a1, y, y + H);
      // (the monsters, who go by the walls alone, can't walk into its high end either)
      const under = f % 2 === 0 ? [-8, STAIR_A] : [-STAIR_A, 8];
      const edge = z0 < 0 ? z1 - 0.6 : z0 + 0.6;
      B.solidLine(under[0], edge, under[1], edge, y, 3, 0.6);
      for (const px of [-10, 10]) for (const pz of [-7, 7]) { B.cyl(wallM, px, y, pz, 1.2, H - 0.8, 10); B.cyl(trimM, px, y, pz, 1.6, 0.8, 10); B.solid(px, pz, 1.3, y, H - 0.8); }
      B.box(glowM, 0, y + 6, z0 < 0 ? z0 + 0.1 : z1 - 0.1, 0.5, 1, 0.3); // a torch on the wall by the stair
      B.light(0, y + H * 0.55, 0, T.glow, 36, 34);
    }
  }
  B.light(0, top + 5, 0, T.glow, 40, 36);

  // the roof: battlements round the parapet, a round turret with a pointed roof at each corner,
  // the Warden's banner and the treasure chest
  for (let s = -S + 4.8; s < S - 3; s += 4.8) {
    B.box(wallM, s, wallH, -mid, 2.4, 2.2, WALL_T); B.box(wallM, s, wallH, mid, 2.4, 2.2, WALL_T);
    B.box(wallM, -mid, wallH, s, WALL_T, 2.2, 2.4); B.box(wallM, mid, wallH, s, WALL_T, 2.2, 2.4);
  }
  for (const [tx, tz] of [[-S, -S], [S, -S], [-S, S], [S, S]]) {
    B.cyl(wallM, tx, plinthLow, tz, TURRET, wallH + 7 - plinthLow, 16);
    B.cyl(trimM, tx, wallH + 5.4, tz, TURRET + 0.8, 1.6, 16);
    B.cone(roofM, tx, wallH + 7, tz, TURRET + 1.6, 13, 16);
    for (let f = 0; f < N; f++) B.box(glowM, tx + Math.sign(tx) * (TURRET - 0.25) * 0.7071, f * H + 6, tz + Math.sign(tz) * (TURRET - 0.25) * 0.7071, 0.9, 3, 0.9);
    B.solidDisc(tx, tz, TURRET, 0, wallH + 7);
  }
  B.cyl(trimM, -10, top, -10, 0.3, 16, 6);
  B.box(plain(T.banner, 0.9), -8, top + 9.5, -10, 3.6, 6, 0.12);
  B.box(plain('#6a4a24', 0.8), 8, top, 6, 2.4, 1.5, 1.5);
  B.box(plain('#d8a030', 0.4, 0.6), 8, top + 1.5, 6, 2.6, 0.3, 1.7);
  B.solid(8, 6, 1.5, top, 1.8);
  // the land's own touch on top
  if (site.region === 'peaks') B.cyl(glowing('#ff5a18', 2), 0, top, -10, 2.4, 0.4, 14); // a pool of lava
  if (site.region === 'fae' || site.region === 'frost') {
    B.mesh(new THREE.OctahedronGeometry(2.6, 0), glowing(T.glow, 1.8), 0, top + 22, 0).scale.set(1, 2.4, 1);
    B.cyl(trimM, 0, top, 0, 1, 16, 8);
    B.solid(0, 0, 1.2, top, 16);
  }
  if (site.region === 'mire') for (let i = 0; i < 9; i++) B.box(plain('#3a5a2a', 1), -S + 3 + i * 5.2, 0, -S - 0.2, 3.6, 4 + (i % 3) * 3, 0.3); // moss and weed up the north wall

  mergeStill(B.g, { cell: 60 });
  for (const l of B.lights) B.g.add(l);
  B.g.position.set(cx, F, cz);

  const walk = solidFloors(cx, F, cz, P + steps + 2, B.floors, B.ramps);
  // Each stair is sealed by a lid of light over its top until the floor it leaves is cleared
  // (setSealed): nothing walks or flies up through it. lids[f] closes the stair up from floor f.
  const lidMat = new THREE.MeshStandardMaterial({ color: T.glow, emissive: T.glow, emissiveIntensity: 1.3, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
  const lids = [];
  for (let f = 0; f < N; f++) {
    const [z0, z1] = stairZ(f), y = (f + 1) * H;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * STAIR_A, z1 - z0), lidMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(0, y - 0.4, (z0 + z1) / 2);
    B.g.add(mesh);
    lids.push({ z0, z1, y, mesh });
  }
  // the sealed lid over (x, z) whose underside is between `lo` and `hi` (the tower's own heights)
  const lidOver = (x, z, lo, hi) => {
    const lx = x - cx, lz = z - cz;
    if (lx < -STAIR_A || lx > STAIR_A) return null;
    for (const l of lids) if (l.mesh.visible && lz >= l.z0 && lz <= l.z1 && l.y - 0.8 >= lo && l.y - 0.8 < hi) return l;
    return null;
  };
  const blockAt = (x, z, feet, head) => walk.blockAt(x, z, feet, head) || !!lidOver(x, z, feet - F, head - F);
  const ceilAt = (x, z, head) => { const l = lidOver(x, z, head - F - 0.05, Infinity); return Math.min(walk.ceilAt(x, z, head), l ? F + l.y - 0.8 : Infinity); };
  const setSealed = (f, on) => { if (lids[f]) lids[f].mesh.visible = on; };
  // where the monsters stand on each floor (world x, y, z), the Warden's place and the chest
  const spots = [];
  for (let f = 0; f < N; f++) {
    const [z0] = stairZ(f), side = z0 < 0 ? 1 : -1; // (keep off the stair)
    spots.push([[cx - 5, F + f * H, cz + side * 2], [cx + 5, F + f * H, cz + side * 12], [cx, F + f * H, cz + side * 14]]);
  }
  const warden = [cx - 3, F + top, cz + 2];
  return { group: B.g, solid: B.solids, floorAt: walk.floorAt, blockAt, ceilAt, setSealed, spots, warden, chest: { x: cx + 8, y: F + top, z: cz + 6 }, top: F + top, ground: F, door: { x: cx, z: cz + S + 3 } };
}

// ---------- the camp ----------
export function buildCamp(site) {
  const T = site.theme;
  const ground = siteGround(site, 14);
  const cx = site.x, cz = site.z;
  const F = heightAt(cx, cz);
  const g = new THREE.Group();
  const solids = [], lights = [];
  const at = (x, z) => heightAt(cx + x, cz + z) - F;
  const add = (m) => { m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const tentM = plain(T.tent, 0.95), poleM = plain('#4a3420', 0.9), stoneM = plain('#5a5550', 1);
  // the tents, in a ring
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4, d = 10;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const t = add(new THREE.Mesh(new THREE.ConeGeometry(2.6, 3.6, 7), tentM));
    t.position.set(x, at(x, z) + 1.7, z);
    const pole = add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.4, 5), poleM));
    pole.position.set(x, at(x, z) + 4, z);
    solids.push({ x: cx + x, z: cz + z, r: 2.4, kind: 'wall', height: 4 });
  }
  // the fire, in a ring of stones, with a spit over it
  const fire = add(new THREE.Mesh(new THREE.ConeGeometry(0.9, 2, 8), glowing(T.fire, 2.4)));
  fire.position.set(0, at(0, 0) + 1, 0);
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; const s = add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.4, 0), stoneM)); s.position.set(Math.cos(a) * 1.5, at(0, 0) + 0.2, Math.sin(a) * 1.5); }
  for (const s of [-1, 1]) { const p = add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 5), poleM)); p.position.set(s * 1.7, at(0, 0) + 1.1, 0); }
  const bar = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.8, 5), poleM)); bar.rotation.z = Math.PI / 2; bar.position.set(0, at(0, 0) + 2.1, 0);
  solids.push({ x: cx, z: cz, r: 1.6, kind: 'wall', height: 1.5 });
  const l = new GlowLight(T.fire, 50, 30, 1.5); l.position.set(0, at(0, 0) + 2.5, 0); lights.push(l);
  // a broken fence of sharpened stakes round it, with gaps
  for (let i = 0; i < 40; i++) {
    if (i % 10 >= 8) continue; // (the gaps)
    const a = (i / 40) * Math.PI * 2, d = 17;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const s = add(new THREE.Mesh(new THREE.ConeGeometry(0.22, 2.6, 5), poleM));
    s.position.set(x, at(x, z) + 1.1, z); s.rotation.set(Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3);
    solids.push({ x: cx + x, z: cz + z, r: 0.45, kind: 'wall', height: 2.4 });
  }
  // the chief's banner and chest
  const pole = add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 6, 6), poleM)); pole.position.set(-3, at(-3, -4) + 3, -4);
  const flag = add(new THREE.Mesh(UNIT, plain(T.fire, 0.9))); flag.scale.set(1.6, 1.1, 0.06); flag.position.set(-2.2, at(-3, -4) + 5.2, -4);
  const chest = add(new THREE.Mesh(UNIT, plain('#6a4a24', 0.8))); chest.scale.set(1.4, 0.9, 0.9); chest.position.set(3, at(3, -4) + 0.45, -4);
  mergeStill(g, { cell: 40 });
  for (const q of lights) g.add(q);
  g.position.set(cx, F, cz);
  const spot = (a, d) => [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
  return { group: g, solid: solids, spots: [0, 1, 2, 3, 4, 5].map((i) => spot((i / 6) * Math.PI * 2 + 0.9, 5 + (i % 2) * 2.5)), chief: spot(-1.6, 3), ground: ground.top };
}
