// The underwater cities of the Merfolk (data/seacities.mjs), built on the sea bed: a plaza with the
// Pearl Lantern, shell houses with lit doorways, coral spires, kelp, whale-rib gates, a column of
// bubbles rising to the surface and a glow on the waves above. Everything of one kind is one
// instanced mesh, so a whole city is about a dozen draws.
import * as THREE from 'three';
import { heightAt } from '../data/world-layout.mjs';
import { allSeaCities, seaCityNear, AIR_RADIUS, FOLK } from '../data/seacities.mjs';

const BUILD_AT = 450, DROP_AT = 650; // metres: built when you come this near, taken down beyond
const CORAL = ['#e86a7a', '#f09a5a', '#b06ad8', '#e8508a', '#f0c060', '#58c8b8'];
const SHELL = ['#f4ece0', '#f0d8e4', '#dcecf4', '#f6e6c8'];

function seeded(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

function buildSeaCity(c) {
  const g = new THREE.Group();
  g.position.set(c.x, c.floor, c.z);
  g.name = c.id;
  const rnd = seeded(c.seed), tmp = new THREE.Object3D(), col = new THREE.Color();
  const bed = (x, z) => heightAt(c.x + x, c.z + z) - c.floor; // the sea bed there, against the middle's
  const owned = [];
  const keep = (o) => { owned.push(o); return o; };
  const std = (color, rough = 0.7, extra = {}) => keep(new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra }));
  // many of one shape, each with its own place, size and colour
  function many(geo, material, list) {
    const mesh = new THREE.InstancedMesh(keep(geo), material, list.length);
    list.forEach(([x, y, z, sx, sy, sz, ry, color], i) => {
      tmp.position.set(x, y, z); tmp.scale.set(sx, sy, sz); tmp.rotation.set(0, ry || 0, 0); tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      if (color) mesh.setColorAt(i, col.set(color));
    });
    mesh.frustumCulled = false;
    g.add(mesh);
    return mesh;
  }

  // the plaza and the Pearl Lantern
  const plaza = new THREE.Mesh(keep(new THREE.CylinderGeometry(15, 17, 4, 28)), std('#cfc4a8', 0.9));
  plaza.position.y = -1.6;
  g.add(plaza);
  const post = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.5, 0.9, 7, 10)), std('#e8dcc8', 0.5));
  post.position.y = 3.9;
  g.add(post);
  const pearl = new THREE.Mesh(keep(new THREE.SphereGeometry(1.7, 18, 14)), keep(new THREE.MeshBasicMaterial({ color: '#e6fdff' })));
  pearl.position.y = 8.6;
  const halo = new THREE.Mesh(pearl.geometry, keep(new THREE.MeshBasicMaterial({ color: '#8ae8ff', transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending })));
  halo.position.y = 8.6;
  g.add(pearl, halo);

  // the shell houses in two rings round the plaza, each with a lit doorway facing the lantern
  const houses = [], doors = [];
  for (let i = 0; i < 14; i++) {
    const ring = i < 6 ? 0 : 1, a = (i / (ring ? 8 : 6)) * Math.PI * 2 + ring * 0.4, d = ring ? 40 + rnd() * 6 : 25 + rnd() * 3;
    const x = Math.cos(a) * d, z = Math.sin(a) * d, r = 4 + rnd() * 2.5, y = bed(x, z) - 0.3;
    houses.push([x, y, z, r, r * (0.75 + rnd() * 0.3), r, 0, SHELL[i % SHELL.length]]);
    doors.push([x - Math.cos(a) * r * 0.93, y + r * 0.22, z - Math.sin(a) * r * 0.93, r * 0.2, r * 0.3, r * 0.2]);
  }
  many(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), std('#ffffff', 0.35), houses);
  many(new THREE.SphereGeometry(1, 8, 6), keep(new THREE.MeshBasicMaterial({ color: '#ffd890' })), doors);

  // coral spires and kelp, thicker towards the edge of the city
  const coral = [], kelp = [];
  for (let i = 0; i < 70; i++) {
    const a = rnd() * Math.PI * 2, d = 19 + rnd() * 40, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (houses.some((h) => Math.hypot(h[0] - x, h[2] - z) < h[3] + 1.5)) continue;
    const h = 2.5 + rnd() * rnd() * 11;
    coral.push([x, bed(x, z) + h / 2 - 0.4, z, 0.5 + h * 0.13, h, 0.5 + h * 0.13, rnd() * 3, CORAL[Math.floor(rnd() * CORAL.length)]]);
  }
  for (let i = 0; i < 50; i++) {
    const a = rnd() * Math.PI * 2, d = 30 + rnd() * 34, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const h = 5 + rnd() * 10;
    kelp.push([x, bed(x, z) + h / 2 - 0.3, z, 0.35, h, 0.12, rnd() * 3, rnd() < 0.5 ? '#2f7a4a' : '#3f8a3a']);
  }
  many(new THREE.ConeGeometry(1, 1, 7), std('#ffffff', 0.8), coral);
  many(new THREE.ConeGeometry(1, 1, 5), std('#ffffff', 0.9), kelp);

  // four gates of great ribs, one on each side
  const ribs = [];
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.3, x = Math.cos(a) * 33, z = Math.sin(a) * 33; ribs.push([x, bed(x, z) - 0.5, z, 1, 1, 1, -a]); }
  const arch = new THREE.TorusGeometry(5, 0.45, 6, 14, Math.PI);
  arch.rotateY(Math.PI / 2);
  many(arch, std('#efe6d2', 0.6), ribs);

  // bubbles rising from the lantern to the surface
  const N = 70, top = c.depth - 8.6;
  const bub = new Float32Array(N * 3), rise = new Float32Array(N);
  for (let i = 0; i < N; i++) { bub[i * 3] = (rnd() - 0.5) * 5; bub[i * 3 + 1] = 8.6 + rnd() * top; bub[i * 3 + 2] = (rnd() - 0.5) * 5; rise[i] = 1.2 + rnd() * 1.6; }
  const bubGeo = keep(new THREE.BufferGeometry());
  bubGeo.setAttribute('position', new THREE.BufferAttribute(bub, 3));
  const bubbles = new THREE.Points(bubGeo, keep(new THREE.PointsMaterial({ color: '#d8f6ff', size: 0.28, transparent: true, opacity: 0.7, depthWrite: false })));
  bubbles.frustumCulled = false;
  g.add(bubbles);

  // the glow on the waves above, that gives the city away to a passing boat
  const glow = new THREE.Mesh(keep(new THREE.CircleGeometry(26, 28)), keep(new THREE.MeshBasicMaterial({ color: '#7ae8ff', transparent: true, opacity: 0.16, depthWrite: false })));
  glow.rotation.x = -Math.PI / 2;
  glow.position.y = c.depth + 0.07;
  g.add(glow);

  let last = 0;
  return {
    group: g,
    update(t) {
      const dt = Math.min(0.1, t - last);
      last = t;
      for (let i = 0; i < N; i++) {
        bub[i * 3 + 1] += rise[i] * dt;
        if (bub[i * 3 + 1] > c.depth - 0.2) bub[i * 3 + 1] = 8.6;
      }
      bubGeo.attributes.position.needsUpdate = true;
      halo.scale.setScalar(1.7 + Math.sin(t * 1.4) * 0.15);
      glow.material.opacity = 0.13 + Math.sin(t * 0.9) * 0.04;
    },
    dispose() { for (const o of owned) o.dispose(); },
  };
}

// The cities near you: built as you come near, with their Merfolk, and taken down behind you
export function createSeaCities(scene) {
  const built = new Map(); // city id → { city, built, folk (are its Merfolk in the water yet?) }
  return {
    update(x, z, creatures) {
      for (const c of allSeaCities()) {
        const d = Math.hypot(c.x - x, c.z - z), b = built.get(c.id);
        if (d < BUILD_AT && !b) {
          const q = { city: c, built: buildSeaCity(c), folk: false };
          scene.add(q.built.group);
          built.set(c.id, q);
        } else if (d > DROP_AT && b) {
          scene.remove(b.built.group);
          b.built.dispose();
          creatures?.removeWhere((m) => m.site === c.id);
          built.delete(c.id);
        }
      }
    },
    tick(t, creatures) {
      for (const q of built.values()) {
        q.built.update(t);
        if (q.folk || !creatures) continue;
        q.folk = true;
        const c = q.city, leash = { x: c.x, z: c.z, r: 48 };
        for (let i = 0; i < FOLK; i++) {
          const a = (i / FOLK) * Math.PI * 2;
          creatures.spawnAt('s_merfolk', c.level, c.x + Math.cos(a) * 24, c.z + Math.sin(a) * 24, { site: c.id, keep: true, leash, deepHome: -(c.depth - 3 - (i % 4) * 2.5) });
        }
        const tr = this.trader(c);
        creatures.spawnAt('s_merfolk', c.level + 20, tr.x, tr.z, { site: c.id, keep: true, stun: Infinity, noHit: true, title: 'Pearl Trader', heading: Math.PI / 2, deepHome: tr.y - c.water, dy: tr.y - c.water });
      }
    },
    // where a city's Pearl Trader waits: beside the lantern, just above the plaza
    trader: (c) => ({ x: c.x + 4, y: c.floor + 2.6, z: c.z }),
    // the city whose trader you are close enough to speak to (`y`: how deep you are), or null
    traderNear(x, y, z) {
      const c = seaCityNear(x, z, 12);
      if (!c || !built.has(c.id)) return null;
      const tr = this.trader(c);
      return Math.hypot(tr.x - x, tr.z - z) < 7 && Math.abs(tr.y - y) < 7 ? c : null;
    },
    // can you breathe here? (under water, near a city's Pearl Lantern)
    airAt: (x, z) => !!seaCityNear(x, z, AIR_RADIUS),
    clear() { for (const q of built.values()) { scene.remove(q.built.group); q.built.dispose(); } built.clear(); },
  };
}
