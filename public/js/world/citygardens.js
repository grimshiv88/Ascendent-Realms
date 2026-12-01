// The green and the grime of a great city (see city.js, which builds it and merges these in):
//   - the plaza's gardens: a ring of lawns round the paved plaza, with a gravel walk, flower beds,
//     trees, benches, two fountains, and two terraces of tables under parasols to sit out at
//   - the castle's private gardens on Castle Hill, hedged in round the outside of its walls: a
//     garden either side of the way to the gate, a walk down each side, and a great garden behind
//     with a fountain, flower beds and a summer house
//   - the terrace of tables in front of the Guild Hall
//   - trees along the main roads through the Noble and Common Quarters
//   - the Dump's bleakness: dead trees, puddles of dirty water, and fires in old barrels
// Everything here stands still, so it is all added to the city's `fixed` group before that is
// merged. Positions are metres from the city's middle; (cx, cz) is that middle in the world.
import * as THREE from 'three';
import { onLayer, flatPlane, flatDisc } from './depthlayer.js';
import { HILL, ROAD_ANGLES, ROAD_HALF, RAMP_WALL, TIERS, alongRoad, hillDist } from '../data/citylevels.mjs';
import { PLAZA_R, GARDEN_R, CASTLE_SPOT, CASTLE_PLAN, CASTLE_GARDEN, RING_ROADS, HILL_ROAD, cityPlan } from '../data/citylayout.mjs';
import { underColosseum } from '../data/arena.mjs';
import { seeded } from '../data/birth.mjs';
import { textTexture } from './spawn.js';

// shapes used many times over (nothing changes them afterwards)
const GEO = {
  trunk: new THREE.CylinderGeometry(0.16, 0.24, 2.4, 6),
  crown: new THREE.IcosahedronGeometry(1, 1),
  cone: new THREE.ConeGeometry(1, 3.2, 8),
  bloom: new THREE.IcosahedronGeometry(0.3, 0),
  seat: new THREE.BoxGeometry(1.9, 0.08, 0.5),
  back: new THREE.BoxGeometry(1.9, 0.5, 0.07),
  leg: new THREE.BoxGeometry(0.09, 0.45, 0.45),
  top: new THREE.CylinderGeometry(0.62, 0.62, 0.06, 12),
  stem: new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6),
  stool: new THREE.CylinderGeometry(0.2, 0.22, 0.45, 8),
  shade: new THREE.ConeGeometry(1.45, 0.55, 10),
  board: new THREE.BoxGeometry(2.6, 0.08, 0.9),
  form: new THREE.BoxGeometry(2.4, 0.07, 0.34),
  trestle: new THREE.BoxGeometry(0.1, 0.74, 0.8),
  barrel: new THREE.CylinderGeometry(0.34, 0.3, 0.9, 10),
  branch: new THREE.CylinderGeometry(0.04, 0.09, 1.5, 5),
};
// the garden gate's arch stones and the ball on a pier
const VOUSSOIR = new THREE.BoxGeometry(0.62, 0.5, 1.0), KEYSTONE = new THREE.BoxGeometry(0.66, 0.72, 1.12), BALL = new THREE.SphereGeometry(0.3, 12, 8);
// the leaves of each land's trees (none: its trees stand bare), and its flowers
const LEAF = { lava: null, bones: null, crystals: ['#9a7ac8', '#7ab8b0'], reeds: ['#3e5a34', '#4a6a3a'] };
const BLOOMS = { lava: ['#ff7a2a', '#c8301a', '#ffb040'], bones: ['#e8dcc0', '#c89a5a', '#a86a3a'], crystals: ['#d8b0ff', '#90fff0', '#f0c0e8'], reeds: ['#b0ffa0', '#e8e08a', '#8ac8a0'] };

// What every part of this file builds with: `group` is in the city's own space, `y` the height of
// the ground it stands on above the plaza. Returns add (a mesh), solid (a post nobody walks through)
// and the furniture.
function kit(group, solid, cx, cz, y, matOf, S) {
  const add = (geo, m, x, yy, z, ry = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y + yy, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true;
    group.add(o);
    return o;
  };
  const post = (x, z, r, height) => solid.push({ x: cx + x, z: cz + z, r, kind: 'wall', height });
  const wood = matOf('#6a4a2e', 0.9), dark = matOf('#3e2a1a', 0.9), stone = matOf('#b4ac9c', 0.95), bark = matOf('#5a4030', 0.95);
  const leaves = (S.decor in LEAF ? LEAF[S.decor] : ['#4a7a3a', '#3e6a32', '#5a8a40'])?.map((c) => matOf(c, 1));
  const blooms = (BLOOMS[S.decor] || ['#e84a5a', '#f0c030', '#f4f0e8', '#b060c8', '#f08a3a']).map((c) => matOf(c, 0.8));
  const along = (x, z, ry, lx, lz) => [x + lx * Math.cos(ry) + lz * Math.sin(ry), z - lx * Math.sin(ry) + lz * Math.cos(ry)];
  return {
    add, post, wood, dark, stone, blooms,
    // a flat piece of ground: a ring's arc from angle a0 to a1 (the city's angles), or a rectangle.
    // `layer`: drawn over the ground and every lower layer it crosses (depthlayer.js), so a path
    // crossing a path, or gravel on the castle's stone, never flickers
    arc(r0, r1, a0, a1, m, yy, layer = 1) {
      const geo = new THREE.RingGeometry(r0, r1, Math.max(6, Math.ceil(((a1 - a0) * r1) / 3)), Math.ceil((r1 - r0) / 4), a0 - Math.PI / 2, a1 - a0);
      geo.rotateX(-Math.PI / 2);
      const o = add(geo, onLayer(m, layer), 0, yy, 0); o.castShadow = false;
      return o;
    },
    flat(x, z, w, d, m, yy, ry = 0, layer = 1) {
      const o = add(flatPlane(w, d), onLayer(m, layer), x, yy, z, ry); o.castShadow = false;
      return o;
    },
    // a round tree (or, `trim`, a clipped cone); where the land's trees are bare, a bare one
    tree(x, z, size = 1, trim = false, seed = 0) {
      const t = add(GEO.trunk, bark, x, 1.2 * size, z); t.scale.setScalar(size);
      post(x, z, 0.35, 3);
      if (!leaves) { bare(x, z, size, seed); return; }
      const m = leaves[seed % leaves.length];
      if (trim) { const c = add(GEO.cone, m, x, 3.2 * size, z); c.scale.set(1.15 * size, size, 1.15 * size); return; }
      const c = add(GEO.crown, m, x, 3.5 * size, z, seed); c.scale.set(1.9 * size, 1.6 * size, 1.9 * size);
      const c2 = add(GEO.crown, leaves[(seed + 1) % leaves.length], x + 0.7 * size, 4.3 * size, z - 0.4 * size, seed * 2); c2.scale.setScalar(1.2 * size);
    },
    // a bench, its back to -z (turned by ry)
    bench(x, z, ry) {
      add(GEO.seat, wood, x, 0.47, z, ry);
      const [bx, bz] = along(x, z, ry, 0, -0.24); add(GEO.back, wood, bx, 0.8, bz, ry);
      for (const lx of [-0.8, 0.8]) { const [px, pz] = along(x, z, ry, lx, 0); add(GEO.leg, dark, px, 0.225, pz, ry); post(px, pz, 0.45, 0.9); }
    },
    // a round table with stools round it, under a parasol
    table(x, z, shadeM, seed = 0) {
      add(GEO.top, wood, x, 0.76, z);
      add(GEO.stem, dark, x, 1.25, z);
      add(GEO.shade, shadeM, x, 2.6, z, seed);
      for (let k = 0; k < 4; k++) { const a = seed + (k / 4) * Math.PI * 2; add(GEO.stool, wood, x + Math.cos(a) * 1.05, 0.225, z + Math.sin(a) * 1.05); }
      post(x, z, 1.2, 1); // (the stools round it too)
    },
    // flowers: a line of them from (x0, z0) to (x1, z1), about `gap` apart
    flowers(x0, z0, x1, z1, gap = 0.8, seed = 0) {
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / gap));
      for (let i = 0; i <= n; i++) bloom(x0 + (x1 - x0) * (i / n), z0 + (z1 - z0) * (i / n), i + seed);
    },
    bloom,
    // a round stone fountain: a basin of water, and a bowl on a pillar in the middle
    fountain(x, z, r, water) {
      add(new THREE.CylinderGeometry(r, r + 0.15, 0.6, 24), stone, x, 0.3, z);
      const lip = add(new THREE.TorusGeometry(r, 0.16, 6, 28), stone, x, 0.62, z); lip.rotation.x = Math.PI / 2;
      const pool = add(new THREE.CircleGeometry(r - 0.1, 24), water, x, 0.63, z); pool.rotation.x = -Math.PI / 2; pool.castShadow = false;
      add(new THREE.CylinderGeometry(0.28, 0.4, 1.9, 10), stone, x, 0.95, z);
      add(new THREE.CylinderGeometry(r * 0.36, 0.2, 0.35, 14), stone, x, 2.0, z);
      const top = add(new THREE.CircleGeometry(r * 0.34, 14), water, x, 2.16, z); top.rotation.x = -Math.PI / 2; top.castShadow = false;
      for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; post(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.5, 0.9); }
      post(x, z, 0.5, 2.2);
    },
  };
  function bloom(x, z, seed) {
    const b = add(GEO.bloom, blooms[Math.abs(seed) % blooms.length], x, 0.22, z, seed);
    b.scale.set(1, 0.7 + (Math.abs(seed * 7) % 3) * 0.2, 1); b.castShadow = false;
  }
  // a tree with no leaves: a few crooked branches
  function bare(x, z, size, seed) {
    for (let k = 0; k < 4; k++) {
      const a = seed + k * 1.7, b = add(GEO.branch, bark, x + Math.cos(a) * 0.45 * size, (2.6 + (k % 2) * 0.5) * size, z + Math.sin(a) * 0.45 * size);
      b.scale.setScalar(size); b.rotation.set(Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7);
    }
  }
}
const SIGNS = new Map(); // (each garden gate's board, by its name)
const waterMat = () => new THREE.MeshStandardMaterial({ color: '#3a7a9a', roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.9 });
// is (x, z) on one of the four main roads (or within `pad` of its edge)?
const onRoad = (x, z, pad) => Object.values(ROAD_ANGLES).some((ra) => { const { along, lat } = alongRoad(x, z, ra); return along > 0 && Math.abs(lat) < ROAD_HALF + pad; });

// The plaza's gardens. The four main roads cut the ring of lawn into four gardens: the two to the
// south have the terraces of tables, the two to the north a fountain each.
export function plazaGardens({ fixed, solid, cx, cz, matOf, S }) {
  const K = kit(fixed, solid, cx, cz, 0, matOf, S);
  const gravel = matOf('#cdbf9a', 1), soil = matOf('#4a3826', 1), paving = matOf(S.paving, 0.95), water = waterMat();
  const shades = [matOf('#f0e6d0', 0.9), matOf(S.tones[0][1], 0.9), matOf(S.tones[1 % S.tones.length][1], 0.9)];
  const at = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
  const r0 = PLAZA_R + 6, WALK = 69;
  for (let q = 0; q < 4; q++) {
    const mid = Math.PI / 4 + q * Math.PI / 2, south = q === 0 || q === 3;
    // (each piece keeps clear of the roads either side: `half` is how far round it may reach at radius r)
    const half = (r, pad) => Math.PI / 4 - Math.asin((ROAD_HALF + pad) / r);
    // the gravel walk, with benches on its inner side facing the shrine
    K.arc(WALK - 1.6, WALK + 1.6, mid - half(WALK, 0.2), mid + half(WALK, 0.2), gravel, 0.02, 2);
    for (const k of south ? [-0.85, 0.85] : [-0.85, -0.42, 0.42, 0.85]) { const a = mid + k * half(WALK, 3), [x, z] = at(a, WALK - 2.6); K.bench(x, z, a + Math.PI); }
    // flower beds: two curved beds by the plaza's edge and a long one along the outside
    for (const [r, parts] of [[r0 + 2.4, south ? [] : [[-0.9, -0.2], [0.2, 0.9]]], [GARDEN_R - 5.5, [[-0.92, -0.36], [-0.28, 0.28], [0.36, 0.92]]]]) {
      for (const [k0, k1] of parts) {
        const a0 = mid + k0 * half(r, 2), a1 = mid + k1 * half(r, 2);
        K.arc(r - 1.3, r + 1.3, a0, a1, soil, 0.035, 4);
        for (const [dr, sd] of [[-0.7, 0], [0, 2], [0.7, 4]]) {
          const n = Math.ceil(((a1 - a0) * r) / 0.95);
          for (let i = 0; i <= n; i++) { const [x, z] = at(a0 + (a1 - a0) * (i / n), r + dr); K.bloom(x, z, i + sd + q); }
        }
      }
    }
    // trees round the outside, between the long bed and the ring road
    for (let k = -3; k <= 3; k++) { const a = mid + (k / 3) * half(GARDEN_R - 2, 4), [x, z] = at(a, GARDEN_R - 2); K.tree(x, z, 1 + ((k + 3 + q) % 3) * 0.12, false, k + 3 + q); }
    if (south) {
      // a paved terrace by the plaza with tables to sit out at, each under its parasol
      const span = half(r0 + 5, 3) * 0.86;
      K.arc(r0, r0 + 10.5, mid - span, mid + span, paving, 0.03, 3);
      let n = 0;
      for (const r of [r0 + 2.8, r0 + 7.4]) {
        const count = Math.floor((2 * span * r) / 5.2);
        for (let i = 0; i < count; i++) { const [x, z] = at(mid - span + ((i + 0.5) / count) * 2 * span, r); K.table(x, z, shades[n % shades.length], n++); }
      }
    } else {
      // a fountain on the walk, in a little paved round, with flowers about it
      const [x, z] = at(mid, WALK);
      const round = K.add(flatDisc(6.2, 28), onLayer(paving, 4), x, 0.03, z); round.castShadow = false;
      K.fountain(x, z, 3.1, water);
    }
  }
}

// The castle's private gardens, on Castle Hill round the outside of the castle's walls, shut in by
// a tall clipped hedge between stone piers. `lamps` gets the spots for its lamp posts and `pads`
// the summer house's floor. `name` is on the boards over the garden gates. In a Monster City
// (`elders`) the great garden behind the castle is the Elders' Circle instead: returns where its
// fire burns, { x, z, y } (or null).
export function castleGardens({ fixed, solid, pads, lamps, cx, cz, matOf, S, stone, stoneBox, elders = false, name = 'Royal Gardens' }) {
  const K = kit(fixed, solid, cx, cz, HILL.y, matOf, S);
  const { base: B, court: C } = CASTLE_PLAN, G = CASTLE_GARDEN;
  const gravel = matOf('#cdbf9a', 1), hedge = matOf('#35602c', 1), soil = matOf('#4a3826', 1), pale = matOf('#e8e2d4', 0.9), roofM = matOf(S.tones[0][1], 0.8), water = waterMat(), cap = matOf('#cfc8b8', 0.9);
  const sx = CASTLE_SPOT.x, xo = C.x + G;                      // the hedge's sides, this far either side of the castle's middle
  const zGate = CASTLE_SPOT.z + C.z1, zFront = zGate + G;      // the castle's gate line, and the front hedge
  const zBase = CASTLE_SPOT.z + B.z0;                          // the back of the castle
  const zBack = HILL.z - Math.sqrt((HILL.r - 8) ** 2 - xo ** 2); // the back hedge, as far back as the hill's top goes
  const way = ROAD_HALF + RAMP_WALL + 2;                       // the way to the castle's gate is left open, this wide either side
  // a run of hedge with a stone pier at each end; `gate`: a gap (from, to along it) under an arch
  const hedgeRun = (x0, z0, x1, z1, gate) => {
    const len = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0);
    const p = (t) => [x0 + (x1 - x0) * (t / len), z0 + (z1 - z0) * (t / len)];
    // a stone pier: a plinth, a shaft of dressed blocks, a cap and a ball on top; solid
    const pier = (t, h) => {
      const [x, z] = p(t);
      K.add(new THREE.BoxGeometry(1.4, 0.3, 1.4), cap, sx + x, 0.15, z, ry);
      K.add(stoneBox(1.05, h, 1.05), stone, sx + x, h / 2, z, ry);
      K.add(new THREE.BoxGeometry(1.4, 0.2, 1.4), cap, sx + x, h + 0.1, z, ry);
      if (!gate || t === 0 || t === len) K.add(BALL, cap, sx + x, h + 0.48, z);
      K.post(sx + x, z, 0.8, h + 0.6);
    };
    for (const [t0, t1] of gate ? [[0, gate[0]], [gate[1], len]] : [[0, len]]) {
      const [mx, mz] = p((t0 + t1) / 2);
      K.add(new THREE.BoxGeometry(t1 - t0, 1.7, 0.9), hedge, sx + mx, 0.85, mz, ry);
      // (solid all along, to both ends)
      const n = Math.ceil((t1 - t0) / 0.8);
      for (let i = 0; i <= n; i++) { const [x, z] = p(t0 + (t1 - t0) * (i / n)); K.post(sx + x, z, 0.55, 1.9); }
      pier(t0, gate && t0 === gate[1] ? 2.9 : 2.3);
      pier(t1, gate && t1 === gate[0] ? 2.9 : 2.3);
    }
    if (gate) {
      // the gate: a round arch of cut stones springing from the two tall piers, a keystone at its
      // crown, and the gardens' name on a board hung under it, facing the way in
      const [mx, mz] = p((gate[0] + gate[1]) / 2), s = Math.sign(x0), R = (gate[1] - gate[0]) / 2, N = 9;
      for (let k = 0; k < N; k++) {
        const th = Math.PI * (k + 0.5) / N, key = k === (N - 1) / 2, [x, z] = p((gate[0] + gate[1]) / 2 + Math.cos(th) * R);
        const v = K.add(key ? KEYSTONE : VOUSSOIR, key ? cap : stone, sx + x, 3.1 + Math.sin(th) * R, z, ry);
        v.rotation.z = th + Math.PI / 2;
      }
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 0.44), new THREE.MeshBasicMaterial({ map: SIGNS.get(name) || SIGNS.set(name, textTexture(name, { board: true })).get(name) }));
      sign.position.set(sx + mx - s * 0.5, HILL.y + 3.1 + R - 0.75, mz); sign.rotation.y = -s * Math.PI / 2;
      fixed.add(sign);
    }
  };
  for (const s of [-1, 1]) {
    hedgeRun(s * way, zFront, s * way, zGate, [G - 8.5, G - 5.5]); // beside the way in, with the garden's gate
    hedgeRun(s * way, zFront, s * xo, zFront);                     // the front
    hedgeRun(s * xo, zFront, s * xo, zBack);                       // the side
    // ---- the front garden: a walk from its gate, a bed of flowers, clipped trees and a bench
    const xm = s * (way + xo) / 2, zm = (zGate + zFront) / 2;
    K.flat(xm, zGate + 7, xo - way - 2, 2.4, gravel, 0.02, 0, 2);
    K.flat(s * (C.x + G / 2), (zGate + 7 + zBase - 6) / 2, 2.6, zGate + 13 - zBase, gravel, 0.022, 0, 3); // and on down the side of the castle, to the great garden
    K.flat(xm, zm + 5, xo - way - 9, 3, soil, 0.035, 0, 4);
    for (const dz of [-0.9, 0, 0.9]) K.flowers(xm - (xo - way - 10) / 2, zm + 5 + dz, xm + (xo - way - 10) / 2, zm + 5 + dz, 0.85, dz * 10 + 9);
    for (const k of [0.25, 0.75]) K.tree(s * (way + (xo - way) * k), zGate + 2.6, 0.9, true, k * 4);
    K.bench(xm, zGate + 4.6, 0);
    // ---- the side walk: clipped trees and flowers along the hedge, a bench half way
    const n = Math.floor((zFront - 6 - zBase) / 9);
    for (let i = 0; i <= n; i++) K.tree(s * (xo - 2.4), zFront - 5 - i * 9, 0.95, true, i);
    K.flowers(s * (xo - 4.6), zFront - 4, s * (xo - 4.6), zBase, 1.1, 3);
    K.bench(s * (C.x + G / 2 + 2.4), (zGate + zBase) / 2, -s * Math.PI / 2);
    lamps.push({ x: sx + s * (C.x + G / 2 - 2), z: (zGate + zBase) / 2 + 12, y: HILL.y }, { x: sx + s * (xo - 6), z: zBase - 8, y: HILL.y });
  }
  hedgeRun(-xo, zBack, xo, zBack); // the back
  const zm = (zBase + zBack) / 2 - 1.5, hw = xo - 4, hd = (zBase - zBack) / 2 - 7;
  for (let x = -xo + 5; x <= xo - 5; x += 10) if (Math.abs(x) > 8 && (!elders || Math.abs(x) > 28)) K.tree(sx + x, zBack + 3.4, 1.15, false, Math.round(x));
  if (elders) return eldersCircle(K, { lamps, matOf, S, x: sx, z: zm, R: Math.min(24, hd - 1) });
  // ---- the great garden behind the castle: a fountain where two walks cross, a ring walk round
  // it, a bed of flowers in each quarter, trees along the back, and a summer house
  K.flat(sx, zm, hw * 2, 2.8, gravel, 0.02, 0, 2);
  K.flat(sx, zm, 2.8, hd * 2, gravel, 0.022, 0, 3);
  K.arc(8, 10.6, 0, Math.PI * 2, gravel, 0.024, 4).position.set(sx, HILL.y + 0.024, zm);
  K.fountain(sx, zm, 4.2, water);
  for (const qx of [-1, 1]) for (const qz of [-1, 1]) {
    const bx = sx + qx * (hw / 2 + 5), bz = zm + qz * (hd / 2 + 4), bw = hw - 16, bd = hd - 12;
    K.flat(bx, bz, bw, bd, soil, 0.035, 0, 5);
    for (let r = -bd / 2 + 0.7; r <= bd / 2 - 0.6; r += 1.4) K.flowers(bx - bw / 2 + 0.6, bz + r, bx + bw / 2 - 0.6, bz + r, 1.25, Math.round(r * 3) + 20);
    // a low box hedge round the bed (to step over)
    for (const [w, d, ox, oz] of [[bw + 1, 0.5, 0, -bd / 2 - 0.3], [bw + 1, 0.5, 0, bd / 2 + 0.3], [0.5, bd + 1, -bw / 2 - 0.3, 0], [0.5, bd + 1, bw / 2 + 0.3, 0]]) K.add(new THREE.BoxGeometry(w, 0.45, d), hedge, bx + ox, 0.225, bz + oz).castShadow = false;
    K.bench(sx + qx * 7.6, zm + qz * 7.6, Math.atan2(-qx, -qz));
  }
  // the summer house at the far end of the middle walk: a round floor, eight pale columns, a pointed roof
  const hz = zm - hd + 1.5;
  K.add(new THREE.CylinderGeometry(4, 4.2, 0.3, 20), K.stone, sx, 0.15, hz);
  pads.push({ x: cx + sx, z: cz + hz, rot: 0, w: 5.8, d: 5.8, top: HILL.y + 0.3 });
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * Math.PI * 2, x = sx + Math.cos(a) * 3.5, z = hz + Math.sin(a) * 3.5;
    K.add(new THREE.CylinderGeometry(0.2, 0.24, 3.1, 10), pale, x, 1.85, z);
    K.post(x, z, 0.3, 3.4);
  }
  K.add(new THREE.CylinderGeometry(4.3, 4.3, 0.3, 20), pale, sx, 3.55, hz);
  K.add(new THREE.ConeGeometry(4.7, 2.4, 20), roofM, sx, 4.9, hz);
  lamps.push({ x: sx - 12, z: zm + 3.4, y: HILL.y }, { x: sx + 12, z: zm - 3.4, y: HILL.y });
  return null;
}

// a rough standing stone, `h` high: a tapering five-sided block, its corners knocked about a little
// so no two look alike (the same few shapes, shared)
const MONOLITHS = [0, 1, 2].map((k) => {
  const geo = new THREE.CylinderGeometry(0.5, 0.8, 1, 5, 3);
  const p = geo.attributes.position;
  let sd = 11 + k * 7;
  const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647 - 0.5; };
  const moved = new Map(); // (each corner moves once, wherever it is repeated)
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!moved.has(key)) moved.set(key, [rnd() * 0.22, p.getY(i) > 0.49 ? rnd() * 0.12 : 0, rnd() * 0.22]);
    const [dx, dy, dz] = moved.get(key);
    p.setXYZ(i, (p.getX(i) + dx) * 1.5, p.getY(i) + 0.5 + dy, (p.getZ(i) + dz) * 0.9);
  }
  geo.computeVertexNormals();
  return geo;
});

// The Elders' Circle of a Monster City, in the garden behind its Citadel: a round court ringed by
// twelve rough standing stones, each on a footing stone with a glowing band of carving on its inner
// face, and a great fire bowl on a stepped dais in the middle. Returns where the fire burns.
function eldersCircle(K, { lamps, matOf, S, x: hx, z: hz, R }) {
  const paving = matOf(S.paving, 0.95), rock = matOf(S.tones[0][0], 0.95), foot = matOf(S.tones[1 % S.tones.length][0], 0.95);
  const rune = matOf(S.lamp[1], 0.6, { emissive: S.lamp[1], emissiveIntensity: 1.4 });
  const ember = matOf('#ff7a2a', 0.6, { emissive: '#ff5a1a', emissiveIntensity: 1.6 });
  const court = K.add(flatDisc(R, 40), onLayer(paving, 4), hx, 0.04, hz); court.castShadow = false;
  for (let k = 0; k < 12; k++) {
    const a = ((k + 0.5) / 12) * Math.PI * 2, x = hx + Math.sin(a) * (R - 3), z = hz + Math.cos(a) * (R - 3), h = 4.4 + (k % 3) * 0.8, face = a + Math.PI;
    K.add(new THREE.BoxGeometry(2.2, 0.5, 1.6), foot, x, 0.25, z, face);
    const st = K.add(MONOLITHS[k % 3], rock, x, 0.45, z, face + (k % 2 ? 0.1 : -0.1)); st.scale.y = h;
    // the carving: a band of runes up the inner face, lit from within
    const [ix, iz] = [x - Math.sin(a) * 0.7, z - Math.cos(a) * 0.7];
    K.add(new THREE.BoxGeometry(0.5, h * 0.55, 0.06), rune, ix, 0.45 + h * 0.42, iz, face).castShadow = false;
    K.post(x, z, 1.05, h + 0.45);
  }
  // the dais: two round steps, and the bowl on top
  K.add(new THREE.CylinderGeometry(4.2, 4.4, 0.4, 20), foot, hx, 0.2, hz);
  K.add(new THREE.CylinderGeometry(3.2, 3.3, 0.4, 20), rock, hx, 0.6, hz);
  K.add(new THREE.CylinderGeometry(2.2, 1.4, 1.1, 14), rock, hx, 1.35, hz);
  const fire = K.add(new THREE.CircleGeometry(1.9, 14), ember, hx, 1.92, hz); fire.rotation.x = -Math.PI / 2; fire.castShadow = false;
  K.post(hx, hz, 2.3, 2);
  for (const a of [0.5, 2.1, 4.2, 5.8]) lamps.push({ x: hx + Math.sin(a) * (R + 2), z: hz + Math.cos(a) * (R + 2), y: HILL.y });
  return { x: hx, z: hz, y: HILL.y + 0.8 };
}

// The terrace in front of the Guild Hall: paving from its steps to the street, long tables with
// benches either side of the way to the door, barrels, and a board for notices. `spot` is the
// hall (see GUILD_SPOT). Returns where folk stand about, and `lamps` gets its two lamp posts.
export function guildTerrace({ fixed, solid, lamps, cx, cz, matOf, S, spot }) {
  const K = kit(fixed, solid, cx, cz, 0, matOf, S);
  const c = Math.cos(spot.rot), s = Math.sin(spot.rot), front = spot.d / 2, deep = 8;
  const at = (lx, lz) => [spot.x + lx * c + (front + lz) * s, spot.z - lx * s + (front + lz) * c];
  const [tx, tz] = at(0, 1.2 + deep / 2);
  K.flat(tx, tz, spot.w + 4, deep, matOf(S.paving, 0.95), 0.03, spot.rot, 3);
  const folk = [];
  [5.6, 9.6, 13.6].forEach((lx, i) => {
    for (const side of [-1, 1]) {
      const [x, z] = at(side * lx, 4.6);
      K.add(GEO.board, K.wood, x, 0.78, z, spot.rot + Math.PI / 2);
      K.post(x, z, 1.1, 0.9); // (the table and the benches either side of it)
      for (const e of [-1, 1]) { const [ex, ez] = at(side * lx, 4.6 + e); K.add(GEO.trestle, K.dark, ex, 0.37, ez, spot.rot); K.post(ex, ez, 0.8, 0.9); }
      for (const e of [-1, 1]) {
        const [fx, fz] = at(side * lx + e * 0.8, 4.6);
        K.add(GEO.form, K.wood, fx, 0.45, fz, spot.rot + Math.PI / 2);
        for (const e2 of [-0.95, 0.95]) { const [px, pz] = at(side * lx + e * 0.8, 4.6 + e2); K.add(GEO.leg, K.dark, px, 0.225, pz, spot.rot + Math.PI / 2).scale.set(1, 1, 0.6); }
      }
      if (i === 1) folk.push(at(side * (lx + 2), 3 + side));
    }
  });
  // barrels by the door, and the notice board at the terrace's edge
  for (const [lx, lz] of [[-4.2, 1.5], [4.2, 1.5], [4.85, 1.9]]) { const [x, z] = at(lx, lz); K.add(GEO.barrel, K.wood, x, 0.45, z); K.post(x, z, 0.4, 0.9); }
  {
    const [x, z] = at(-(spot.w / 2 - 1), deep + 0.2), ry = spot.rot + Math.PI * 0.82;
    const b = new THREE.Group(); b.position.set(x, 0, z); b.rotation.y = ry; fixed.add(b);
    const put = (geo, m, px, py, pz) => { const o = new THREE.Mesh(geo, m); o.position.set(px, py, pz); o.castShadow = true; b.add(o); };
    for (const px of [-1.3, 1.3]) put(new THREE.BoxGeometry(0.16, 2.6, 0.16), K.dark, px, 1.3, 0);
    put(new THREE.BoxGeometry(2.8, 1.6, 0.1), K.wood, 0, 1.7, 0);
    put(new THREE.BoxGeometry(3.1, 0.12, 0.6), K.dark, 0, 2.62, 0.1);
    const notes = [matOf('#efe6cc', 0.9), matOf('#e2d4a8', 0.9)];
    [[-0.9, 2.0], [-0.2, 1.9], [0.6, 2.05], [-0.6, 1.4], [0.2, 1.35], [0.95, 1.45]].forEach(([px, py], i) => put(new THREE.BoxGeometry(0.5, 0.42, 0.02), notes[i % 2], px, py, 0.07));
    K.post(x, z, 1.2, 2.7);
    folk.push(at(-(spot.w / 2 - 3.2), deep - 1.6));
  }
  for (const side of [-1, 1]) { const [x, z] = at(side * (spot.w / 2 + 1), deep - 0.6); lamps.push({ x, z, y: 0 }); }
  return folk;
}

// Trees either side of the main roads through the Noble and Common Quarters, one every 14 m,
// and `lamps` gets a lamp post between every other pair. None where a ring road crosses or a
// market stall stands, and none out in the Dump.
export function avenueTrees({ fixed, solid, lamps, cx, cz, matOf, S }) {
  const K = kit(fixed, solid, cx, cz, 0, matOf, S);
  const stalls = cityPlan().stalls, from = RING_ROADS[0].r + RING_ROADS[0].w / 2 + 4, to = TIERS[2].r1 - 6;
  for (const [name, ra] of Object.entries(ROAD_ANGLES)) {
    if (name === 'north') continue; // (the ramp, then Castle Hill)
    let n = 0;
    for (let along = from; along <= to; along += 14, n++) {
      if (RING_ROADS.some((R) => Math.abs(along - R.r) < R.w / 2 + 3.5)) continue;
      for (const side of [-1, 1]) {
        const lat = side * (ROAD_HALF + 2.6), x = Math.sin(ra) * along + Math.cos(ra) * lat, z = Math.cos(ra) * along - Math.sin(ra) * lat;
        if (stalls.some((st) => Math.hypot(st.x - x, st.z - z) < 5)) continue;
        K.tree(x, z, 1.05 + (n % 3) * 0.1, false, n + (side > 0 ? 1 : 0));
        if (n % 4 === (side > 0 ? 0 : 2)) lamps.push({ x: x + Math.sin(ra) * 7, z: z + Math.cos(ra) * 7, y: 0 });
      }
    }
  }
}

// The Dump's bleakness, on its waste ground and between its rows of shacks: dead trees, puddles
// of dirty water, and old barrels with a fire in them (their spots are returned, for the glow).
export function dumpBleak({ fixed, solid, cx, cz, matOf, S, placeId }) {
  const K = kit(fixed, solid, cx, cz, 0, matOf, { ...S, decor: 'bones' }); // (every tree here is bare)
  const rnd = seeded(`${placeId}:bleak`);
  const mud = new THREE.MeshStandardMaterial({ color: '#2e2a22', roughness: 0.25, metalness: 0.1 }), rust = matOf('#5a3a26', 0.85);
  const ember = new THREE.MeshStandardMaterial({ color: '#ff8a3a', emissive: '#ff5a1a', emissiveIntensity: 1.8 });
  const r0 = TIERS[3].r0 + 6, r1 = TIERS[3].r1 - 8, fires = [];
  const things = cityPlan();
  const taken = [...things.family, ...things.sale, ...things.junk, ...things.yards, ...things.idlers, ...things.stalls, ...things.shops].filter((o) => Math.hypot(o.x, o.z) > r0 - 8);
  const clear = (x, z, pad) => !onRoad(x, z, 6) && hillDist(x, z) > HILL_ROAD.r + 12 && !underColosseum(placeId, x, z, pad + 3)
    && !RING_ROADS.some((R) => Math.abs(Math.hypot(x, z) - R.r) < R.w / 2 + pad) && !taken.some((o) => Math.hypot(o.x - x, o.z - z) < pad + 4.5);
  for (let i = 0; i < 150; i++) {
    const a = rnd() * Math.PI * 2, r = r0 + rnd() * (r1 - r0), x = Math.sin(a) * r, z = Math.cos(a) * r, kind = i % 5;
    if (!clear(x, z, kind === 4 ? 0.6 : 2)) continue;
    if (kind < 2) K.tree(x, z, 0.9 + rnd() * 0.5, false, i);
    else if (kind < 4) { const p = K.add(flatDisc(1.2 + rnd() * 1.8, 12), onLayer(mud, 2), x, 0.028, z); p.scale.set(1, 1, 0.6 + rnd() * 0.5); p.rotation.y = rnd() * 3; p.castShadow = false; }
    else if (fires.length < 14) {
      K.add(GEO.barrel, rust, x, 0.45, z);
      const glow = K.add(new THREE.CircleGeometry(0.3, 10), ember, x, 0.91, z); glow.rotation.x = -Math.PI / 2; glow.castShadow = false;
      K.post(x, z, 0.4, 0.9);
      fires.push({ x, z });
    }
  }
  return fires;
}
