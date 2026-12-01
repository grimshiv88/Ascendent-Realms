// Walls are solid exactly where they are drawn: walk up to any stone wall, pillar, plinth or
// buttress in a King's castle or a Monster Tower and you are stopped at its face, never half inside
// it. Every stone block standing on a floor is walked round, a body's edge pushed 0.15 m into each
// face, and something must stop it there: a blocker (a chain of round blockers spaced too far apart
// let you sink into a thick wall between two of them) or a stair's or floor's solid side.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { solidAt } from '../public/js/world/land.js';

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
