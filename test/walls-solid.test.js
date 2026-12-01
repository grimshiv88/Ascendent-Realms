// Walls are solid exactly where they are drawn: walk up to any stone wall, pillar, plinth or
// buttress in a King's castle or a Monster Tower and you are stopped at its face, never half inside
// it. Every stone block standing on a floor is walked round, a body's edge pushed 0.15 m into each
// face, and something must stop it there: a blocker (a chain of round blockers spaced too far apart
// let you sink into a thick wall between two of them) or a stair's or floor's solid side.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { solidAt } from '../public/js/world/land.js';
import { surfaceAt, placesWithPositions } from '../public/js/data/world-layout.mjs';

// (no page here: a canvas that draws nothing, for the stone textures)
const ctx2d = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ({ addColorStop() {}, data: new Uint8ClampedArray(4) })), set: (t, k, v) => { t[k] = v; return true; } });
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => ctx2d }) };

// Build something, noting every block of laid stone as it is put in (they are merged away after)
function build(make) {
  const seen = [], add0 = THREE.Object3D.prototype.add;
  THREE.Object3D.prototype.add = function (...o) { for (const m of o) if (m.isMesh && m.geometry?.userData.laid) seen.push(m); return add0.apply(this, o); };
  try { return { built: make(), seen }; } finally { THREE.Object3D.prototype.add = add0; }
}

// Every place round the foot of a wall where a body sinks into it. (x, z, F): the building's middle
// and ground, which its blocks are measured from.
function leaks({ built, seen }, x0, z0, F) {
  const boxes = [];
  for (const o of seen) {
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld), s = bb.getSize(new THREE.Vector3());
    if (s.y >= 2 && s.x >= 0.8 && s.z >= 0.8) boxes.push(bb); // (walls and pillars, not steps or trim)
  }
  const inBox = (x, y, z) => boxes.some((q) => x > q.min.x + 0.05 && x < q.max.x - 0.05 && z > q.min.z + 0.05 && z < q.max.z - 0.05 && y + 0.5 > q.min.y && y + 0.5 < q.max.y);
  const stone = (x, z, y, r) => [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([u, v]) => built.blockAt(x + u, z + v, y, y + 1.8));
  const stopped = (x, z, r, y) => stone(x, z, y, r - 0.12) || built.solid.some((e) => e.r > 0 && !e.camOnly && !e.step && Math.hypot(e.x - x, e.z - z) < e.r + r && solidAt(e, y, null));
  const out = [];
  for (const q of boxes) {
    // (only blocks with a floor at their foot: not a lintel over a gate or a merlon up on a wall)
    const foot = built.floorAt(q.max.x + 0.5 + x0, (q.min.z + q.max.z) / 2 + z0, q.min.y + F + 0.9);
    if (Math.abs(Math.max(foot, F) - F - q.min.y) > 0.9) continue;
    const y = q.min.y + 0.05;
    for (const bR of [0.25, 0.5, 0.9]) {
      const o = bR - 0.15; // the body's edge 0.15 m into the face
      const pts = [];
      for (let x = q.min.x + 0.3; x < q.max.x - 0.3; x += 0.25) pts.push([x, q.min.z - o], [x, q.max.z + o]);
      for (let z = q.min.z + 0.3; z < q.max.z - 0.3; z += 0.25) pts.push([q.min.x - o, z], [q.max.x + o, z]);
      for (const [x, z] of pts) if (!inBox(x, y, z) && !stopped(x + x0, z + z0, bR, y + F)) out.push({ x: +x.toFixed(2), z: +z.toFixed(2), y: +y.toFixed(1), body: bR });
    }
  }
  return { blocks: boxes.length, out };
}

test('a King\'s castle: no wall, pillar, plinth or buttress you can sink into', async () => {
  const { buildKingCastle } = await import('../public/js/world/kingcastle.js');
  const { allCastles } = await import('../public/js/data/kings.mjs');
  for (const c of allCastles()) { // (every theme: their wonders differ)
    const { blocks, out } = leaks(build(() => buildKingCastle(c)), c.x, c.z, c.flat);
    assert.ok(blocks > 200, `only ${blocks} blocks found`);
    assert.deepEqual(out.slice(0, 5), [], c.race);
  }
});

test('a Monster Tower: no wall you can sink into', async () => {
  const { buildTower } = await import('../public/js/world/strongholds.js');
  const { allSites } = await import('../public/js/data/sites.mjs');
  const one = new Map(); // (one of each land's look)
  for (const q of allSites()) if (q.kind === 'tower' && !one.has(q.region)) one.set(q.region, q);
  for (const s of one.values()) {
    const b = build(() => buildTower(s));
    const { blocks, out } = leaks(b, s.x, s.z, b.built.ground);
    assert.ok(blocks > 20, `only ${blocks} blocks found`);
    assert.deepEqual(out.slice(0, 5), [], s.id);
  }
});

test('waystone standing stones are solid', async () => {
  const { buildPortal } = await import('../public/js/world/portal.js');
  const { allPortals } = await import('../public/js/data/portals.mjs');
  const p = allPortals()[0];
  const { solid } = buildPortal(p);
  for (let i = 0; i < 6; i++) { // (where each stone stands: walking into it, you are stopped)
    const a = (i / 6) * Math.PI * 2, x = p.x + Math.cos(a) * 3.6, z = p.z + Math.sin(a) * 3.6;
    assert.ok(solid.some((e) => Math.hypot(e.x - x, e.z - z) < e.r), `stone ${i}`);
  }
});

// ---- the rest of the world's buildings: every upright box and round post (towers, pillars) ----
// Build something, noting every box and cylinder put in, and where each ends up in the world (most
// are merged away: their place is taken as they are taken out, against the group they were built in)
function buildShapes(make) {
  const seen = [], gone = new Map(), add0 = THREE.Object3D.prototype.add, rm0 = THREE.Object3D.prototype.remove;
  const shape = (m) => m.isMesh && (m.geometry?.type === 'BoxGeometry' || m.geometry?.type === 'CylinderGeometry');
  const rootOf = (o) => { while (o.parent) o = o.parent; return o; };
  THREE.Object3D.prototype.add = function (...o) { for (const m of o) if (shape(m)) seen.push(m); return add0.apply(this, o); };
  THREE.Object3D.prototype.remove = function (...o) {
    for (const m of o) if (shape(m) && m.parent === this) { const r = rootOf(this); gone.set(m, { r, rel: r.matrixWorld.clone().invert().multiply(m.matrixWorld) }); }
    return rm0.apply(this, o);
  };
  let built;
  try { built = make(); } finally { THREE.Object3D.prototype.add = add0; THREE.Object3D.prototype.remove = rm0; }
  const root = built.group;
  root.updateMatrixWorld(true);
  const shapes = [];
  for (const m of seen) {
    const g = gone.get(m);
    const M = rootOf(m) === root ? m.matrixWorld : g?.r === root ? root.matrixWorld.clone().multiply(g.rel) : null;
    if (M) shapes.push({ m, M });
  }
  return { built, shapes };
}

// Every place round the foot of an upright box or round post (2 m or more high) where a body
// pushed 0.15 m into its face isn't stopped. groundAt(x, z): the ground there.
function shapeLeaks({ built, shapes }, groundAt) {
  const up = new THREE.Vector3(), v = new THREE.Vector3(), w = new THREE.Vector3();
  const list = [];
  for (const { m, M } of shapes) {
    const P = m.geometry.parameters, p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    M.decompose(p, q, sc);
    if (up.set(0, 1, 0).applyQuaternion(q).y < 0.995) continue; // (tilted: roofs, slides)
    const round = m.geometry.type === 'CylinderGeometry';
    if (round && Math.abs(sc.x - sc.z) > 0.01) continue;
    const h = P.height, H = h * sc.y;
    const r0 = round ? P.radiusBottom : 0, r1 = round ? P.radiusTop : 0;
    const W = round ? 2 * Math.max(r0, r1) * sc.x : P.width * sc.x, D = round ? W : P.depth * sc.z;
    if (H < 2 || W < (round ? 0.7 : 0.8) || D < (round ? 0.7 : 0.8)) continue; // (not rails, poles, lamp posts)
    list.push({ m, round, M, inv: M.clone().invert(), w: round ? 0 : P.width, d: round ? 0 : P.depth, h, r0, r1, sc, p, W, D, H, bot: p.y - H / 2, top: p.y + H / 2 });
  }
  const G = 8, grid = (items, span) => {
    const at = new Map();
    for (const it of items) {
      const [x, z, r] = span(it);
      for (let i = Math.floor((x - r) / G); i <= Math.floor((x + r) / G); i++) for (let j = Math.floor((z - r) / G); j <= Math.floor((z + r) / G); j++) { const k = i * 100003 + j; if (!at.has(k)) at.set(k, []); at.get(k).push(it); }
    }
    return (x, z) => at.get(Math.floor(x / G) * 100003 + Math.floor(z / G)) || [];
  };
  const near = grid(list, (b) => [b.p.x, b.p.z, Math.hypot(b.W, b.D) / 2]);
  const solids = grid(built.solid.filter((e) => e.r > 0 && !e.camOnly && !e.step && e.kind !== 'chest'), (e) => [e.x, e.z, e.r + 1]);
  // inside another shape (a wall's face hidden in the next block, a tower's foot in its wall)
  const inside = (x, y, z) => near(x, z).some((b) => {
    w.set(x, y + 0.5, z).applyMatrix4(b.inv);
    if (Math.abs(w.y) >= b.h / 2) return false;
    if (b.round) return Math.hypot(w.x, w.z) < Math.min(b.r0, b.r1) - 0.05;
    return Math.abs(w.x) < b.w / 2 - 0.05 && Math.abs(w.z) < b.d / 2 - 0.05;
  });
  const stopped = (x, z, r, y) => solids(x, z).some((e) => Math.hypot(e.x - x, e.z - z) < e.r + r && solidAt(e, y, groundAt)) || !!built.blockAt?.(x, z, y, y + 1.8);
  const out = [];
  for (const b of list) {
    const g = groundAt(b.p.x, b.p.z);
    if (b.bot > g + 0.9) continue; // (up off the ground: a lintel, a merlon, a chimney)
    for (const bR of [0.3, 0.9]) {
      const o = bR - 0.15; // (the body's edge 0.15 m into the face)
      const pts = [];
      if (b.round) {
        const r = Math.max(b.r0, b.r1) + o / b.sc.x, n = Math.max(12, Math.ceil((2 * Math.PI * r * b.sc.x) / 0.5));
        for (let i = 0; i < n; i++) pts.push([Math.cos((i / n) * 2 * Math.PI) * r, Math.sin((i / n) * 2 * Math.PI) * r]);
      } else {
        const ox = o / b.sc.x, oz = o / b.sc.z;
        for (let x = -b.w / 2 + 0.3 / b.sc.x; x < b.w / 2 - 0.3 / b.sc.x; x += 0.5 / b.sc.x) pts.push([x, -b.d / 2 - oz], [x, b.d / 2 + oz]);
        for (let z = -b.d / 2 + 0.3 / b.sc.z; z < b.d / 2 - 0.3 / b.sc.z; z += 0.5 / b.sc.z) pts.push([-b.w / 2 - ox, z], [b.w / 2 + ox, z]);
      }
      for (const [lx, lz] of pts) {
        v.set(lx, 0, lz).applyMatrix4(b.M);
        const y = Math.max(b.bot, groundAt(v.x, v.z)) + 0.05;
        if (y > b.top - 1.6) continue; // (low enough there to step or climb onto)
        if (inside(v.x, y, v.z) || stopped(v.x, v.z, bR, y)) continue;
        out.push({ x: +v.x.toFixed(1), z: +v.z.toFixed(1), y: +y.toFixed(1), body: bR, shape: `${b.round ? 'post' : 'box'} ${b.W.toFixed(1)}x${b.H.toFixed(1)}x${b.D.toFixed(1)}`, b });
      }
    }
  }
  if (process.env.WALLS_DEBUG) {
    const by = new Map();
    for (const o of out) { const k = `${o.shape} at ${(o.b.p.x).toFixed(1)},${(o.b.p.z).toFixed(1)} bot ${(o.b.bot - groundAt(o.b.p.x, o.b.p.z)).toFixed(2)} col ${o.b.m.material?.color?.getHexString?.()}`; by.set(k, (by.get(k) || 0) + 1); }
    console.log([...by].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, n]) => `${n}\t${k}`).join('\n'));
    for (const o of out.slice(0, 2)) console.log(o.x, o.z, o.y, o.body, built.solid.filter((e) => Math.hypot(e.x - o.x, e.z - o.z) < 5).map((e) => [+(e.x - o.x).toFixed(2), +(e.z - o.z).toFixed(2), e.r, e.y === undefined ? '-' : +(e.y - o.y).toFixed(1), e.height, e.step ? 'step' : '', e.camOnly ? 'cam' : ''].join(' ')));
  }
  for (const o of out) delete o.b;
  return { shapes: list.length, out };
}

test('the great cities: ring walls, Castle Hill, the Emperors\' Castle, citadels, houses and towers', async () => {
  const { buildCitySteps } = await import('../public/js/world/city.js');
  const { finish } = await import('../public/js/world/merge.js');
  const bad = [];
  for (const place of placesWithPositions().filter((q) => q.city)) {
    const { shapes, out } = shapeLeaks(buildShapes(() => finish(buildCitySteps(place, {}))), surfaceAt);
    assert.ok(shapes > 2000, `only ${shapes} walls found`);
    if (out.length) bad.push({ at: place.id, n: out.length, first: out.slice(0, 3) });
  }
  assert.deepEqual(bad, []);
});

test('villages, home towns and monster villages: no wall or post you can sink into', async () => {
  const { buildVillage } = await import('../public/js/world/city.js');
  const { buildHomeTown } = await import('../public/js/world/hometown.js');
  const { buildMobVillage } = await import('../public/js/world/mobvillage.js');
  const { newVillage, VILLAGE_KIND } = await import('../public/js/data/mobvillages.mjs');
  const places = placesWithPositions(), bad = [];
  const check = (at, make) => { const { out } = shapeLeaks(buildShapes(make), surfaceAt); if (out.length) bad.push({ at, n: out.length, first: out.slice(0, 3) }); };
  for (const place of places.filter((q) => q.village).slice(0, 6)) check(place.id, () => buildVillage(place));
  for (const place of places.filter((q) => !q.city && !q.cave && !q.village)) check(place.id, () => buildHomeTown(place));
  // (one of each race's look, big ones: every kind of hut, the lookout tower and the fence)
  const region = { goblin: 'warrens', slime: 'frost', fairy: 'fae', lizardman: 'sun', naga: 'mire', dragonewt: 'peaks' };
  for (const race of Object.keys(VILLAGE_KIND)) {
    let v;
    for (let i = 0; i < 50 && v?.race !== race; i++) v = newVillage(1000, 1000, region[race], Math.random, 'big', 60);
    check(race, () => buildMobVillage(v));
  }
  assert.deepEqual(bad, []);
});

test('caves: the rock wall stops you all the way round, inside and out', async () => {
  const { buildCave } = await import('../public/js/world/caves.js');
  const caves = placesWithPositions().filter((q) => q.cave);
  const ray = new THREE.Raycaster(), from = new THREE.Vector3(), dir = new THREE.Vector3();
  const bad = [];
  for (const place of caves.slice(0, 8)) {
    const built = buildCave(place);
    built.group.updateMatrixWorld(true);
    const rock = [];
    built.group.traverse((o) => { if (o.isMesh && o.material?.side === THREE.DoubleSide && o.geometry.attributes.position.count > 1000) rock.push(o); });
    const floor = built.group.position.y + 0.3;
    for (let i = 0; i < 180; i++) {
      const a = (i / 180) * Math.PI * 2;
      dir.set(Math.cos(a), 0, Math.sin(a));
      for (const up of [0.1, 1.0, 1.8]) {
        from.set(place.x, floor + up, place.z);
        ray.set(from, dir); ray.far = 30;
        const hit = ray.intersectObjects(rock, false)[0];
        if (!hit) continue; // (the doorway)
        // and from outside, walking in, where the same ray leaves the rock
        from.set(place.x + dir.x * 30, floor + up, place.z + dir.z * 30);
        ray.set(from, dir.clone().negate()); ray.far = 30;
        const back = ray.intersectObjects(rock, false)[0];
        for (const bR of [0.3, 0.9]) {
          // walking straight at it, stopped by the time the body's edge is 0.15 m into the rock
          const stops = (d) => { const x = place.x + dir.x * d, z = place.z + dir.z * d; return built.solid.some((e) => e.r > 0 && Math.hypot(e.x - x, e.z - z) < e.r + bR && solidAt(e, floor, null)); };
          const walk = (d0, d1) => { for (let k = 0, n = Math.ceil(Math.abs(d1 - d0) / 0.1); k <= n; k++) if (stops(d0 + ((d1 - d0) * k) / n)) return true; return false; };
          if (!walk(0, hit.distance - bR + 0.15)) bad.push({ cave: place.id, side: 'in', a: +a.toFixed(2), up, body: bR });
          if (back && !walk(30, 30 - back.distance + bR - 0.15)) bad.push({ cave: place.id, side: 'out', a: +a.toFixed(2), up, body: bR });
        }
      }
    }
  }
  assert.deepEqual(bad.slice(0, 8), [], `${bad.length} spots`);
});
