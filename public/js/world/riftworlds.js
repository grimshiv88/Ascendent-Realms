// What stands about in the world beyond a Gate (data/rifts.mjs WORLDS): trees in a forest, fallen
// columns in ruins, dunes and cacti in a desert, ice spikes, a swamp's pools and dead trees, lava
// pools, great crystals, or torches along a cavern's walls. All of it is still, so it is merged into a
// few meshes (one per material), and each chamber gets at most one or two glow lights, so a Gate
// costs about what a cave does to draw.
import * as THREE from 'three';
import { mergeStill } from './merge.js';
import { GlowLight } from './lightpool.js';
import { seeded } from '../data/birth.mjs';

const mat = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true, ...more });
const glowMat = (color, k = 1.6) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.4 });

// `L`: the cave's layout, `shape`/`floorAt`: from buildDepths, `avoid`: spots to keep clear ({x, z, r}:
// the veins, nests, chests and the way out). Returns { group, solid } (`solid`: what you can't walk through).
export function dressWorld(W, cave, L, shape, floorAt, avoid) {
  const g = new THREE.Group();
  const solid = [];
  const rnd = seeded(`dress${cave.id}`);
  const clear = (x, z, r) => shape(x, z).d < -r && avoid.every((a) => Math.hypot(a.x - x, a.z - z) > a.r + r + 0.6);
  // a few spots in each chamber between `from` and `to` of the way out to its edge
  const spots = (c, n, from, to, r) => {
    const out = [];
    for (let k = 0; k < n * 3 && out.length < n; k++) {
      const a = rnd() * Math.PI * 2, d = c.r * (from + rnd() * (to - from));
      const x = c.x + Math.cos(a) * d, z = c.z + Math.sin(a) * d;
      if (clear(x, z, r)) out.push({ x, z, y: floorAt(x, z), a });
    }
    return out;
  };
  const put = (geo, m, x, y, z, sx = 1, sy = 1, sz = sx, ry = 0, rx = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.rotation.set(rx, ry, rz);
    g.add(o);
    return o;
  };
  const block = (x, z, r, height) => solid.push({ x, z, r, kind: 'prop', height });
  const lights = []; // (one or two to a chamber)
  const light = (color, x, y, z, k = 30, dist = 22) => { const l = new GlowLight(color, k, dist, 1.2); l.position.set(x, y, z); lights.push(l); };

  const cone = new THREE.ConeGeometry(1, 1, 7), cyl = new THREE.CylinderGeometry(1, 1, 1, 8), ball = new THREE.IcosahedronGeometry(1, 0);
  const box = new THREE.BoxGeometry(1, 1, 1), disc = new THREE.CircleGeometry(1, 14), oct = new THREE.OctahedronGeometry(1, 0);
  disc.rotateX(-Math.PI / 2);

  for (const c of L.all) {
    const big = c.r / 9; // (more in the bigger chambers)
    switch (W.props) {
      case 'torches': {
        // torches on posts round the walls, and stalagmites
        const post = mat('#4a3424'), flame = glowMat('#ffb050', 2.2), stone = mat(W.wall);
        for (const s of spots(c, Math.round(4 * big), 0.82, 0.92, 0.3)) {
          put(cyl, post, s.x, s.y + 0.9, s.z, 0.07, 1.8);
          put(cone, flame, s.x, s.y + 2.0, s.z, 0.14, 0.4);
        }
        for (const s of spots(c, Math.round(5 * big), 0.6, 0.95, 0.5)) { const h = 1 + rnd() * 2.5; put(cone, stone, s.x, s.y + h / 2, s.z, 0.35 + rnd() * 0.3, h); block(s.x, s.z, 0.45, h); }
        light('#ffb060', c.x, c.y + 4.5, c.z, 40, c.r * 2.6);
        break;
      }
      case 'trees': {
        // tall trees round the glade, bushes, and glowing mushrooms in the grass
        const bark = mat('#5a3e26'), leaf = mat('#3e7a2e'), leaf2 = mat('#5a8f32'), bush = mat('#3a6a28'), shroom = glowMat('#a8ffb0', 1.2);
        for (const s of spots(c, Math.round(7 * big), 0.55, 0.95, 0.6)) {
          const h = 5 + rnd() * 5;
          put(cyl, bark, s.x, s.y + h * 0.35, s.z, 0.28, h * 0.7);
          put(cone, rnd() < 0.5 ? leaf : leaf2, s.x, s.y + h * 0.75, s.z, 1.8 + rnd(), h * 0.6, 1.8 + rnd(), rnd() * 6);
          put(cone, leaf, s.x, s.y + h * 1.05, s.z, 1.2, h * 0.4);
          block(s.x, s.z, 0.45, h);
        }
        for (const s of spots(c, Math.round(5 * big), 0.4, 0.95, 0.5)) put(ball, bush, s.x, s.y + 0.3, s.z, 0.8 + rnd() * 0.5, 0.6, 0.8 + rnd() * 0.5, rnd() * 6);
        for (const s of spots(c, Math.round(4 * big), 0.3, 0.9, 0.2)) put(cone, shroom, s.x, s.y + 0.25, s.z, 0.25, 0.25);
        break;
      }
      case 'columns': {
        // columns standing, broken, and fallen, and blocks of rubble
        const stone = mat('#b8aa90'), dark = mat('#8a7e68');
        for (const s of spots(c, Math.round(5 * big), 0.55, 0.9, 0.8)) {
          const h = rnd() < 0.4 ? 1 + rnd() * 2 : 5 + rnd() * 3;
          put(box, dark, s.x, s.y + 0.2, s.z, 1.5, 0.4, 1.5);
          put(cyl, stone, s.x, s.y + 0.4 + h / 2, s.z, 0.55, h);
          if (h > 4) put(box, dark, s.x, s.y + 0.6 + h, s.z, 1.4, 0.4, 1.4);
          block(s.x, s.z, 0.8, h);
        }
        for (const s of spots(c, Math.round(3 * big), 0.3, 0.8, 1.6)) { put(cyl, stone, s.x, s.y + 0.5, s.z, 0.5, 3.5, 0.5, s.a, 0, Math.PI / 2); block(s.x, s.z, 1.2, 1); }
        for (const s of spots(c, Math.round(5 * big), 0.3, 0.95, 0.5)) put(box, dark, s.x, s.y + 0.25, s.z, 0.6 + rnd() * 0.6, 0.5, 0.6 + rnd() * 0.6, rnd() * 6);
        break;
      }
      case 'dunes': {
        // low dunes, sandstone boulders and cacti
        const sand = mat(W.floor), rockM = mat('#a07a4e'), cactus = mat('#4f7a3a');
        for (const s of spots(c, Math.round(4 * big), 0.5, 0.95, 1)) put(ball, sand, s.x, s.y - 0.3, s.z, 2.5 + rnd() * 2, 1.2, 2 + rnd() * 2, rnd() * 6);
        for (const s of spots(c, Math.round(3 * big), 0.6, 0.95, 0.8)) { put(ball, rockM, s.x, s.y + 0.5, s.z, 1 + rnd() * 0.6, 1, 1, rnd() * 6); block(s.x, s.z, 0.9, 1.5); }
        for (const s of spots(c, Math.round(3 * big), 0.4, 0.9, 0.4)) {
          const h = 2 + rnd() * 1.5;
          put(cyl, cactus, s.x, s.y + h / 2, s.z, 0.25, h);
          put(cyl, cactus, s.x + 0.4, s.y + h * 0.6, s.z, 0.15, h * 0.4);
          block(s.x, s.z, 0.35, h);
        }
        break;
      }
      case 'ice': {
        // ice spikes and snow drifts
        const ice = new THREE.MeshStandardMaterial({ color: '#bfe4ff', emissive: '#4aa0e0', emissiveIntensity: 0.25, roughness: 0.15, metalness: 0.1, flatShading: true });
        const snow = mat('#f4f8fc');
        for (const s of spots(c, Math.round(6 * big), 0.55, 0.95, 0.6)) { const h = 2 + rnd() * 4; put(cone, ice, s.x, s.y + h / 2, s.z, 0.5 + rnd() * 0.4, h, 0.5 + rnd() * 0.4, rnd() * 6, (rnd() - 0.5) * 0.3); block(s.x, s.z, 0.55, h); }
        for (const s of spots(c, Math.round(4 * big), 0.3, 0.95, 1)) put(ball, snow, s.x, s.y - 0.2, s.z, 2 + rnd() * 1.5, 0.8, 1.6 + rnd(), rnd() * 6);
        break;
      }
      case 'swamp': {
        // dark pools, dead trees, reeds and glowing toadstools
        const water = new THREE.MeshStandardMaterial({ color: '#2a3a28', roughness: 0.08, metalness: 0.3 });
        const deadwood = mat('#4a3e30'), reed = mat('#7a8a4a'), shroom = glowMat('#d8ff7a', 1.3);
        for (const s of spots(c, Math.round(3 * big), 0.25, 0.8, 1.8)) { put(disc, water, s.x, s.y + 0.06, s.z, 1.6 + rnd()); block(s.x, s.z, 1.2, 0.2); }
        for (const s of spots(c, Math.round(4 * big), 0.6, 0.95, 0.5)) {
          const h = 4 + rnd() * 3;
          put(cyl, deadwood, s.x, s.y + h / 2, s.z, 0.25, h, 0.25, 0, (rnd() - 0.5) * 0.2);
          put(cyl, deadwood, s.x + 0.6, s.y + h * 0.7, s.z, 0.1, 1.8, 0.1, s.a, 0, 0.9);
          block(s.x, s.z, 0.4, h);
        }
        for (const s of spots(c, Math.round(8 * big), 0.3, 0.95, 0.2)) for (let k = 0; k < 4; k++) put(cyl, reed, s.x + (rnd() - 0.5) * 0.6, s.y + 0.6, s.z + (rnd() - 0.5) * 0.6, 0.03, 1.2 + rnd() * 0.6, 0.03, 0, (rnd() - 0.5) * 0.3);
        for (const s of spots(c, Math.round(4 * big), 0.3, 0.9, 0.2)) put(cone, shroom, s.x, s.y + 0.2, s.z, 0.2, 0.2);
        break;
      }
      case 'lava': {
        // pools of lava (you can't walk into them) and black rock spikes
        const lava = glowMat('#ff6a1a', 2.4), crust = mat('#1e1614'), basalt = mat('#2a2220');
        for (const s of spots(c, Math.round(2 * big), 0.3, 0.75, 2.2)) {
          const r = 1.5 + rnd() * 0.8;
          put(disc, crust, s.x, s.y + 0.04, s.z, r + 0.4);
          put(disc, lava, s.x, s.y + 0.08, s.z, r);
          block(s.x, s.z, r, 0.3);
          light('#ff6a2a', s.x, s.y + 1.5, s.z, 25, 14);
        }
        for (const s of spots(c, Math.round(5 * big), 0.6, 0.95, 0.5)) { const h = 1.5 + rnd() * 3; put(cone, basalt, s.x, s.y + h / 2, s.z, 0.5, h, 0.5, rnd() * 6); block(s.x, s.z, 0.5, h); }
        light('#ff8a4a', c.x, c.y + 5, c.z, 40, c.r * 2.4);
        break;
      }
      case 'crystals': {
        // great glowing crystals round the walls
        const cols = ['#b88aff', '#7ad8ff', '#ff9ae0'];
        const mats = cols.map((k) => glowMat(k, 1.3));
        for (const s of spots(c, Math.round(6 * big), 0.6, 0.95, 0.6)) { const h = 2 + rnd() * 3; put(oct, mats[Math.floor(rnd() * 3)], s.x, s.y + h * 0.4, s.z, 0.5, h, 0.5, rnd() * 6, (rnd() - 0.5) * 0.5); block(s.x, s.z, 0.5, h); }
        light(cols[Math.floor(rnd() * 3)], c.x, c.y + 4.5, c.z, 40, c.r * 2.6);
        break;
      }
    }
  }
  // (the Gates lie more than two million metres out, where a graphics card holds a point only to the
  // nearest quarter metre: merged with their points stored that far out, everything shook as you
  // walked. So the pieces are kept close to the group's own corner, and the group is moved out there.)
  const ox = L.entry.x, oz = L.entry.z;
  for (const o of [...g.children, ...lights]) { o.position.x -= ox; o.position.z -= oz; }
  g.position.set(ox, 0, oz);
  mergeStill(g);
  for (const l of lights) g.add(l);
  return { group: g, solid };
}
