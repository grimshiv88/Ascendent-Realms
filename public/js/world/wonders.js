// Drawing the wonders of the realm (see data/wonders.mjs): one great sight in every land.
// Each is built when you come within a few kilometres (they are big enough to see from far off),
// merged into a few meshes, with solid circles round its base so you can't walk through it.
import * as THREE from 'three';
import { heightAt } from '../data/world-layout.mjs';
import { mergeStill } from './merge.js';
import { GlowLight } from './lightpool.js';

const M = new Map();
const mat = (color, r = 0.85, m = 0) => { const k = `${color}${r}${m}`; if (!M.has(k)) M.set(k, new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, flatShading: true })); return M.get(k); };
const glow = (color, k = 1.6, opacity = 1) => { const key = `g${color}${k}${opacity}`; if (!M.has(key)) M.set(key, new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.4, transparent: opacity < 1, opacity })); return M.get(key); };

// a little random that is the same every time for the same wonder
const rng = (seed) => { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };

export function buildWonder(w) {
  const g = new THREE.Group();
  const solid = [];
  // the ground under it: the lowest of a few points round it, so it never floats
  let base = Infinity;
  for (let i = 0; i < 9; i++) { const a = (i / 8) * Math.PI * 2, r = i ? w.r * 0.6 : 0; base = Math.min(base, heightAt(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r)); }
  const R = rng(w.id.length * 7919 + w.x);
  const put = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.set(sx, sy, sz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  const hard = (x, z, r, h = 200, y = 0) => { if (r <= 5) { solid.push({ x: w.x + x, z: w.z + z, r, kind: 'rock', y: base + y - 2, height: h }); return; } const n = Math.ceil((Math.PI * 2 * r) / 3); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; solid.push({ x: w.x + x + Math.cos(a) * (r - 1.8), z: w.z + z + Math.sin(a) * (r - 1.8), r: 1.8, kind: 'rock', y: base + y - 2, height: h }); } };
  const light = (x, y, z, c, p, d) => { const l = new GlowLight(c, p, d, 1.3); l.position.set(x, y, z); g.add(l); };

  switch (w.look) {
    case 'tree': { // the Elder Tree: a vast trunk with roots like walls, and a crown of glowing leaves
      const bark = mat('#5a4430', 0.95), leaf = mat('#3f7a34', 0.9), shine = glow('#c8ffb0', 0.9);
      put(new THREE.CylinderGeometry(9, 16, 80, 14), bark, 0, 38, 0);
      put(new THREE.CylinderGeometry(5, 9, 40, 12), bark, 0, 96, 0);
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + R() * 0.3; put(new THREE.CylinderGeometry(1.2, 3.8, 30, 7), bark, Math.cos(a) * 20, 3, Math.sin(a) * 20, 0, -a, Math.PI / 2 - 0.25).rotation.order = 'YXZ'; hard(Math.cos(a) * 22, Math.sin(a) * 22, 3.5, 10); }
      hard(0, 0, 16);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; put(new THREE.CylinderGeometry(1.5, 3, 40, 7), bark, Math.cos(a) * 16, 92, Math.sin(a) * 16, Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); }
      for (let i = 0; i < 22; i++) {
        const a = R() * Math.PI * 2, d = 10 + R() * 34, y = 95 + R() * 40;
        put(new THREE.IcosahedronGeometry(14 + R() * 10, 1), leaf, Math.cos(a) * d, y, Math.sin(a) * d, R(), R(), R(), 1, 0.7, 1);
      }
      for (let i = 0; i < 40; i++) { const a = R() * Math.PI * 2, d = 14 + R() * 40; put(new THREE.SphereGeometry(1.2, 6, 4), shine, Math.cos(a) * d, 84 + R() * 30, Math.sin(a) * d); }
      light(0, 60, 0, '#b8ffa0', 120, 160);
      break;
    }
    case 'bones': { // the first dragon's bones: a spine 150 m long, arching ribs, two great horns
      const bone = mat('#e8dcc2', 0.75), ash = mat('#3a3434', 1);
      put(new THREE.CylinderGeometry(70, 80, 3, 20), ash, 0, -0.5, 0);
      const L = 150;
      for (let i = 0; i < 40; i++) {
        const t = i / 39, z = -L / 2 + t * L, y = 6 + Math.sin(t * Math.PI) * 14 - (t > 0.8 ? (t - 0.8) * 40 : 0);
        put(new THREE.DodecahedronGeometry(3.6 - t * 1.8, 0), bone, Math.sin(t * 5) * 4, Math.max(1, y), z);
        if (t > 0.15 && t < 0.6 && i % 2 === 0) for (const s of [-1, 1]) put(new THREE.TorusGeometry(20 - Math.abs(t - 0.37) * 40, 1.5, 6, 12, Math.PI * 0.85), bone, Math.sin(t * 5) * 4, Math.max(1, y) - 12, z, 0, s > 0 ? 0 : Math.PI, s * 0.2);
      }
      hard(0, -L / 2 - 4, 5, 16);
      // where the head lay: a heap of broken bone and two great horns, half buried (no skull, no face)
      const sx = 4, sz = -L / 2 - 10;
      for (let i = 0; i < 7; i++) put(new THREE.DodecahedronGeometry(3 + R() * 3, 0), bone, sx + (R() - 0.5) * 14, 2, sz + (R() - 0.5) * 16, R(), R(), R(), 1, 0.6, 1.3);
      for (const s of [-1, 1]) {
        put(new THREE.ConeGeometry(2, 22, 8), bone, sx + s * 6, 8, sz + 4, -1.2, 0, -s * 0.6);
        // the wing bones, spread on the ash
        for (let k = 0; k < 4; k++) put(new THREE.CylinderGeometry(0.7, 1, 40 + k * 6, 6), bone, s * (25 + k * 4), 1, -20 + k * 8, Math.PI / 2, 0, s * (1.1 + k * 0.25));
      }
      put(new THREE.SphereGeometry(2.4, 8, 6), glow('#ff6020', 1.8), sx, 3, sz); // an ember still burning in the heap
      light(sx, 10, sz, '#ff6a20', 60, 60);
      break;
    }
    case 'arch': { // the Sundered Arch: a red-rock arch 60 m high, split down the middle by a seam of green crystal
      const rock = mat('#9a6a4a', 1), band = mat('#b8805a', 1), seam = glow('#7aff40', 1.8);
      for (const side of [-1, 1]) { // the two legs, leaning in
        put(new THREE.CylinderGeometry(9, 14, 46, 9), rock, side * 26, 22, 0, 0, 0, side * 0.12);
        for (let k = 0; k < 3; k++) put(new THREE.CylinderGeometry(14.4 - k * 1.6, 14.6 - k * 1.6, 2.2, 9), band, side * (26 - k * 1.2), 6 + k * 12, 0, 0, 0, side * 0.12);
        hard(side * 26, 0, 13);
      }
      put(new THREE.TorusGeometry(26, 9, 8, 18, Math.PI), rock, 0, 42, 0, 0, 0, 0, 1, 0.8, 1); // the span
      put(new THREE.BoxGeometry(3, 34, 10), seam, 0, 56, 0); // the crystal seam that splits the top
      for (let i = 0; i < 6; i++) put(new THREE.OctahedronGeometry(2.4 + R() * 2, 0), seam, (R() - 0.5) * 8, 44 + R() * 20, (R() - 0.5) * 12, R(), R(), R(), 0.6, 1.6, 0.6);
      light(0, 52, 8, '#7aff40', 90, 90);
      for (let i = 0; i < 16; i++) { const a = R() * Math.PI * 2, d = 40 + R() * 30; put(new THREE.DodecahedronGeometry(3 + R() * 6, 0), rock, Math.cos(a) * d, 1, Math.sin(a) * d, R(), R(), R()); }
      break;
    }
    case 'isle': { // the Moonwell Isle: a rock floating in the air, a tree of light on it and a waterfall of light
      const rock = mat('#6a6478', 1), grass = mat('#5a9a5a', 0.9), fall = glow('#b8d8ff', 1.4, 0.55), star = glow('#f4eaff', 2.4);
      const Y = 70;
      put(new THREE.ConeGeometry(36, 60, 9), rock, 0, Y - 30, 0, Math.PI, 0, 0);
      put(new THREE.CylinderGeometry(36, 36, 4, 9), grass, 0, Y + 2, 0);
      put(new THREE.CylinderGeometry(1.6, 2.6, 22, 8), mat('#e8e0f0', 0.7), 0, Y + 15, 0);
      put(new THREE.IcosahedronGeometry(10, 1), glow('#d8b0ff', 0.8), 0, Y + 30, 0);
      put(new THREE.BoxGeometry(8, Y + 4, 2), fall, 30, Y / 2, 12, 0, 0.4, 0);
      put(new THREE.CylinderGeometry(14, 14, 1, 16), glow('#b8d8ff', 1, 0.5), 33, 1, 16);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; put(new THREE.OctahedronGeometry(3, 0), star, Math.cos(a) * 46, Y + 8 + Math.sin(i) * 6, Math.sin(a) * 46, 0, 0, 0, 0.6, 1.8, 0.6); }
      light(0, Y + 30, 0, '#d0a8ff', 120, 150);
      break;
    }
    case 'crown': { // the Sunken Crown: a giant's crown of gold, tipped half into the swamp, and a toppled pillar
      const stone = mat('#7a8a76', 1), moss = mat('#4a6a3a', 1), gold = mat('#c8a040', 0.4, 0.6), gem = glow('#c8ff6a', 1.6);
      // the crown, tipped over into the water: its ring, eight points and a green gem under each
      const crown = new THREE.Group();
      crown.position.set(0, 6, 0); crown.rotation.set(0.35, 0, 0.1);
      g.add(crown);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(22, 24, 14, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#c8a040', roughness: 0.4, metalness: 0.6, flatShading: true, side: THREE.DoubleSide }));
      crown.add(ring);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const point = new THREE.Mesh(new THREE.ConeGeometry(3.2, 12, 6), gold); point.position.set(Math.cos(a) * 21.5, 13, Math.sin(a) * 21.5); crown.add(point);
        const stone = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), gem); stone.position.set(Math.cos(a) * 23.6, 1, Math.sin(a) * 23.6); stone.rotation.y = -a; stone.scale.set(0.5, 1, 1); crown.add(stone);
      }
      crown.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      put(new THREE.SphereGeometry(30, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), moss, 0, -6, 0, 0, 0, 0, 1, 0.3, 1);
      hard(0, 0, 24, 30);
      // the toppled pillar, lying in the water a little way off, its broken end sticking up
      const hx = 50, hz = 22;
      put(new THREE.CylinderGeometry(4, 4.6, 44, 10), stone, hx, 3, hz, Math.PI / 2 - 0.1, 0.5, 0);
      put(new THREE.CylinderGeometry(4.6, 5.4, 12, 10), stone, hx - 18, 6, hz - 10, 0.3, 0, 0.2);
      hard(hx, hz, 6, 10); hard(hx - 18, hz - 10, 6, 12);
      light(0, 24, 18, '#c8ff6a', 60, 60);
      break;
    }
    case 'ice': { // the Frozen Heart: towers of glowing ice round a heart of blue light
      const ice = glow('#9ad8ff', 0.45, 0.85), deep = glow('#3a9aff', 1.2), snow = mat('#f2f6fa', 0.9);
      put(new THREE.CylinderGeometry(55, 60, 3, 18), snow, 0, -0.5, 0);
      put(new THREE.OctahedronGeometry(10, 0), deep, 0, 20, 0, 0, 0, 0, 1, 1.6, 1);
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + R() * 0.3, d = i < 5 ? 14 : 22 + R() * 20, h = i < 5 ? 70 + R() * 30 : 25 + R() * 30;
        put(new THREE.CylinderGeometry(0, 6 + R() * 4, h, 6), ice, Math.cos(a) * d, h / 2 - 2, Math.sin(a) * d, (R() - 0.5) * 0.4, R(), (R() - 0.5) * 0.4);
        hard(Math.cos(a) * d, Math.sin(a) * d, 5);
      }
      light(0, 22, 0, '#60b8ff', 120, 120);
      break;
    }
    case 'pyramid': { // the Sun Pyramid: a great stepped pyramid with a golden cap, and obelisks round it
      const sand = mat('#d8b878', 1), gold = mat('#f0c040', 0.3, 0.8);
      for (let i = 0; i < 9; i++) { const s = 130 - i * 14; put(new THREE.BoxGeometry(s, 10, s), sand, 0, 5 + i * 10, 0); }
      put(new THREE.ConeGeometry(8, 12, 4), gold, 0, 96, 0, 0, Math.PI / 4, 0);
      put(new THREE.BoxGeometry(14, 18, 4), mat('#6a5030', 1), 0, 9, 65);
      put(new THREE.SphereGeometry(2, 10, 8), glow('#ffd060', 2.2), 0, 104, 0);
      for (const [x, z] of [[-90, 90], [90, 90], [-90, -90], [90, -90]]) { put(new THREE.CylinderGeometry(1.5, 3.5, 34, 4), sand, x, 17, z, 0, Math.PI / 4, 0); put(new THREE.ConeGeometry(1.6, 4, 4), gold, x, 36, z, 0, Math.PI / 4, 0); hard(x, z, 3.5, 40); }
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; hard(Math.cos(a) * 58, Math.sin(a) * 58, 5, 100); }
      light(0, 100, 0, '#ffd070', 120, 140);
      break;
    }
  }
  mergeStill(g);
  g.position.set(w.x, base, w.z);
  return { group: g, solid };
}
