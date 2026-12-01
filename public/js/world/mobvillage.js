// What a monster village looks like: a ring of rough huts in the race's colours (the chief's the
// biggest), a fence of sharpened stakes open at an east and a west gate, a fire in the middle with
// the cooking pot by it, a woodpile, a rack of drying hides, a watchtower, and the village chest,
// locked until every monster of the village is beaten. Looted, it lies in ruins: burnt huts, the
// fire out, the fence broken, until its folk have built it up again (see data/mobvillages.mjs).
// Also where its folk go about their day (spots, beds, posts: see creatures.js folkLife).
import * as THREE from 'three';
import { GlowLight } from './lightpool.js';
import { mergeStill } from './merge.js';
import { surfaceAt } from '../data/world-layout.mjs';
import { textTexture } from './spawn.js';
import { villageName, sizeOf, hutsStanding, hasTower } from '../data/mobvillages.mjs';

const LOOKS = {
  goblin: { wall: '#6b5a3c', roof: '#4a3b22', banner: '#5a8a2a' },
  slime: { wall: '#5d7f8c', roof: '#3b6170', banner: '#6fb8e8' },
  fairy: { wall: '#a77fbf', roof: '#5e8c4a', banner: '#e6b3ff' },
  lizardman: { wall: '#6e7a4a', roof: '#4a5a2e', banner: '#3a8a6a' },
  naga: { wall: '#4b6b7a', roof: '#2e4a5a', banner: '#4ac0c0' },
  dragonewt: { wall: '#7a4a3a', roof: '#3a2a2a', banner: '#d0502a' },
};
const HUT_R = 2.6;
const TOWER_Y = 3.2; // the watchtower's floor, above the ground

export function buildMobVillage(v, now = Date.now()) {
  const L = LOOKS[v.race] || LOOKS.goblin;
  const ruined = !!v.ruined;
  const g = new THREE.Group();
  const fixed = new THREE.Group(); // everything that never moves, merged into a few meshes at the end
  g.add(fixed);
  const baseY = surfaceAt(v.x, v.z); // (the land as drawn, so nothing hangs in the air)
  g.position.set(v.x, baseY, v.z);
  const solid = [];
  const mat = (color, more) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, ...more });
  const wall = mat(L.wall), roof = mat(L.roof), wood = mat('#5a3d22'), dark = mat('#1a120a', { roughness: 1 });
  const earth = mat('#5a4a38', { roughness: 1 }), char = mat('#231c16', { roughness: 1, side: THREE.DoubleSide }), hide = mat('#8a6a48', { side: THREE.DoubleSide });
  const iron = mat('#3a3a3c', { metalness: 0.6, roughness: 0.5 });
  const at = (x, z) => surfaceAt(v.x + x, v.z + z) - baseY;
  // the lowest and highest ground under a round footprint
  const span = (x, z, r) => {
    let lo = at(x, z), hi = lo;
    for (let k = 0; k < 8; k++) { const h = at(x + Math.cos(k * Math.PI / 4) * r, z + Math.sin(k * Math.PI / 4) * r); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return [lo, hi];
  };
  const put = (parent, geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  const W = (x, z) => ({ x: v.x + x, z: v.z + z }); // (a spot in the world)
  const doors = []; // { hinge, x, z (the doorway, in the world), open }
  const beds = []; // the doorways of the standing huts: where the workers go to sleep
  const work = []; // the spots where the folk work or sit: { x, z, face, work }

  // the huts, in a ring with their doors to the fire; the first is the chief's, bigger than the rest
  const SZ = sizeOf(v);
  const standing = hutsStanding(v, now);
  for (let i = 0; i < SZ.huts; i++) {
    const a = (i / SZ.huts) * Math.PI * 2 + 0.4;
    const x = Math.cos(a) * SZ.ring, z = Math.sin(a) * SZ.ring;
    const s = i === 0 ? 1.3 : 1, R = HUT_R * s;
    const hut = new THREE.Group();
    // the hut stands on the highest ground under it, on a base of packed earth that reaches down to
    // the lowest, so no side hangs in the air on a slope
    const [lo, hi] = span(x, z, R * 1.1);
    const base = hi - lo + 0.6;
    put(hut, new THREE.CylinderGeometry(R * 1.06, R * 1.14, base, 10), earth, 0, -base / 2 + 0.05, 0);
    hut.position.set(x, hi, z);
    hut.rotation.y = Math.atan2(-x, -z);
    const dl = Math.hypot(x, z) || 1, dr = R * 1.04 + 0.6;
    if (i < standing) {
      put(hut, new THREE.CylinderGeometry(R, R * 1.08, 2.4 * s, 10), wall, 0, 1.2 * s, 0);
      put(hut, new THREE.ConeGeometry(R * 1.35, 2.4 * s, 10), roof, 0, 2.4 * s + 1.2 * s, 0);
      put(hut, new THREE.PlaneGeometry(1.1, 1.7), dark, 0, 0.85, R * 1.04 + 0.01);
      if (i === 0) { // the chief's banner on its roof
        put(hut, new THREE.CylinderGeometry(0.06, 0.06, 2.2, 5), wood, 0, 4.8 * s, 0);
        put(hut, new THREE.BoxGeometry(0.05, 0.7, 1.1), mat(L.banner), 0, 5.4 * s, 0.55);
      }
      // a door of planks that swings open for whoever comes to it (you or the folk)
      const hinge = new THREE.Group();
      hinge.userData.moves = true;
      hinge.position.set(-0.55, 0, R * 1.04 + 0.04);
      put(hinge, new THREE.BoxGeometry(1.1, 1.7, 0.08), wood, 0.55, 0.85, 0);
      hut.add(hinge);
      const door = W(x - (x / dl) * dr, z - (z / dl) * dr);
      doors.push({ hinge, ...door, open: 0 });
      beds.push({ ...door, chief: i === 0 });
    } else {
      // burnt down: a ring of charred wall and the fallen roof beside it
      put(hut, new THREE.CylinderGeometry(R, R * 1.08, 0.8, 10, 1, true), char, 0, 0.4, 0);
      const fallen = put(hut, new THREE.ConeGeometry(R * 1.1, 2, 8), char, R * 0.5, 0.7, -R * 0.3);
      fallen.rotation.z = 1.25;
    }
    fixed.add(hut);
    // (as wide as drawn: the wall flares to 1.08 R at its foot and the earth under it to 1.14 R)
    solid.push({ x: v.x + x, z: v.z + z, r: R * 1.14 + 0.05, kind: 'wall', height: i < standing ? 5 * s : 1.2 });
  }
  // a fence of stakes, open at the east and west gates (a broken one when the village is in ruins)
  const stake = new THREE.CylinderGeometry(0.12, 0.16, 2, 5);
  const stakes = Math.round(SZ.fence * 3);
  for (let i = 0; i < stakes; i++) {
    const a = (i / stakes) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) < 0.12) continue; // the gates
    if (ruined && i % 3 === 1) continue;
    const x = Math.cos(a) * SZ.fence, z = Math.sin(a) * SZ.fence;
    const s = put(fixed, stake, wood, x, at(x, z) + 0.75, z); // (driven into the ground)
    s.rotation.z = Math.cos(a) * 0.15 + (ruined && i % 3 === 2 ? 0.6 : 0); s.rotation.x = -Math.sin(a) * 0.15;
  }
  // where the gate guards stand, facing out
  const posts = [[1, Math.PI / 2], [-1, -Math.PI / 2]].map(([side, heading]) => ({ ...W(side * (SZ.fence - 1.5), 0), heading }));

  // the fire (out, in the ruins), the banner, and the seats round it
  const fy = at(0, 0);
  put(fixed, new THREE.CylinderGeometry(0.9, 1, 0.3, 8), ruined ? char : wood, 0, fy + 0.15, 0);
  let flame = null, fireLight = null;
  if (!ruined) {
    flame = put(g, new THREE.ConeGeometry(0.55, 1.3, 7), new THREE.MeshBasicMaterial({ color: '#ff9a3a', transparent: true, opacity: 0.85 }), 0, fy + 0.9, 0);
    flame.userData.moves = true;
    fireLight = new GlowLight('#ff9a3a', 2, 18, 1.5);
    fireLight.position.y = fy + 1.5;
    g.add(fireLight);
  }
  solid.push({ x: v.x, z: v.z, r: 1, kind: 'fire', height: 1.6 }); // (as high as the flame)
  put(fixed, new THREE.CylinderGeometry(0.08, 0.08, 5, 6), wood, -3, at(-3, -2) + 2.5, -2);
  const flag = put(g, new THREE.PlaneGeometry(1.6, 1), mat(L.banner, { side: THREE.DoubleSide }), -2.2, at(-3, -2) + 4.4, -2);
  flag.userData.moves = true;
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4, x = Math.cos(a) * 2.4, z = Math.sin(a) * 2.4;
    work.push({ ...W(x, z), face: Math.atan2(-x, -z), seat: true });
  }

  if (!ruined) {
    // the cooking pot on its legs, by the fire, stirred by whoever is cooking
    const px = -1.6, pz = 2.4, py = at(px, pz);
    put(fixed, new THREE.CylinderGeometry(0.55, 0.4, 0.6, 10), iron, px, py + 0.7, pz);
    for (let k = 0; k < 3; k++) {
      const leg = put(fixed, new THREE.CylinderGeometry(0.04, 0.04, 1.3, 4), iron, px + Math.cos(k * 2.1) * 0.45, py + 0.55, pz + Math.sin(k * 2.1) * 0.45);
      leg.rotation.set(Math.sin(k * 2.1) * 0.3, 0, -Math.cos(k * 2.1) * 0.3);
    }
    solid.push({ ...W(px, pz), r: 0.6, kind: 'wall', height: 1.1 });
    work.push({ ...W(px, pz + 1.1), face: Math.PI, work: true });
    // the woodpile and the chopping block, between the fire and the huts
    const wa = 2.6, wr = SZ.ring * 0.55, wx = Math.cos(wa) * wr, wz = Math.sin(wa) * wr, wy = at(wx, wz);
    for (let k = 0; k < 9; k++) {
      const log = put(fixed, new THREE.CylinderGeometry(0.16, 0.16, 1.6, 6), wood, wx + (k % 3 - 1) * 0.34, wy + 0.16 + Math.floor(k / 3) * 0.3, wz);
      log.rotation.x = Math.PI / 2;
    }
    put(fixed, new THREE.CylinderGeometry(0.35, 0.4, 0.55, 8), wood, wx + 1.4, at(wx + 1.4, wz) + 0.27, wz);
    solid.push({ ...W(wx, wz), r: 0.9, kind: 'wall', height: 1 });
    work.push({ ...W(wx + 1.4, wz + 0.9), face: Math.PI, work: true });
    // a rack of hides drying in the sun
    const ra = 4.1, rr = SZ.ring * 0.55, rx = Math.cos(ra) * rr, rz = Math.sin(ra) * rr, ry = at(rx, rz);
    const rack = new THREE.Group();
    rack.position.set(rx, ry, rz);
    rack.rotation.y = ra;
    for (const s of [-1, 1]) put(rack, new THREE.CylinderGeometry(0.06, 0.07, 2, 5), wood, 0, 1, s * 1.1);
    const bar = put(rack, new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5), wood, 0, 1.9, 0);
    bar.rotation.x = Math.PI / 2;
    for (const s of [-0.55, 0.55]) put(rack, new THREE.PlaneGeometry(0.9, 1.1), hide, 0, 1.3, s).rotation.y = Math.PI / 2;
    fixed.add(rack);
    solid.push({ ...W(rx, rz), r: 1.2, kind: 'wall', height: 2 });
    work.push({ ...W(rx * 0.8, rz * 0.8), face: Math.atan2(rx, rz), work: true });
    // barrels and a crate of stores by the chest
    for (const [bx, bz] of [[4.2, 0.2], [4.4, 1.3], [3.6, 2.4]]) put(fixed, new THREE.CylinderGeometry(0.38, 0.34, 0.9, 8), wood, bx, at(bx, bz) + 0.45, bz);
    put(fixed, new THREE.BoxGeometry(0.8, 0.8, 0.8), wood, 4.8, at(4.8, 2.4) + 0.4, 2.4);
    work.push({ ...W(3.4, -0.6), face: 0.6 });
  }

  // the watchtower inside the fence, on the north side, with the lookout's floor up top
  let tower = null;
  if (hasTower(v)) {
    const tr = (SZ.ring + SZ.fence) / 2 + 0.5, tx = 0, tz = -tr, ty = at(tx, tz);
    const T = new THREE.Group();
    T.position.set(tx, ty, tz);
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(T, new THREE.CylinderGeometry(0.12, 0.15, TOWER_Y + (ruined ? -1.6 : 1.4), 6), ruined ? char : wood, lx, (TOWER_Y + (ruined ? -1.6 : 1.4)) / 2, lz);
    if (!ruined) {
      put(T, new THREE.BoxGeometry(2.6, 0.2, 2.6), wood, 0, TOWER_Y, 0);
      for (const [rx, rz, w, d] of [[0, -1.25, 2.6, 0.08], [0, 1.25, 2.6, 0.08], [-1.25, 0, 0.08, 2.6], [1.25, 0, 0.08, 2.6]]) put(T, new THREE.BoxGeometry(w, 0.5, d), wood, rx, TOWER_Y + 0.6, rz);
      put(T, new THREE.ConeGeometry(2.1, 1.2, 4), roof, 0, TOWER_Y + 2.3, 0).rotation.y = Math.PI / 4;
      // a ladder up the side that faces the fire
      for (const s of [-0.25, 0.25]) put(T, new THREE.BoxGeometry(0.06, TOWER_Y, 0.06), wood, s, TOWER_Y / 2, 1.35);
      for (let k = 1; k < 6; k++) put(T, new THREE.BoxGeometry(0.5, 0.05, 0.05), wood, 0, k * TOWER_Y / 6, 1.35);
      tower = { ...W(tx, tz), y: baseY + ty + TOWER_Y + 0.1 };
    }
    fixed.add(T);
    solid.push({ ...W(tx, tz), r: 1.5, kind: 'wall', height: TOWER_Y });
  }

  // the name, over the fire
  const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: textTexture(villageName(v)), depthWrite: false }));
  sign.scale.set(6, 1.5, 1);
  sign.position.set(0, fy + 7, 0);
  g.add(sign);

  // the chest, locked while any of the village is left standing (open and empty in the ruins)
  const cx = 2.6, cz = 1.2;
  const chestG = new THREE.Group();
  chestG.userData.moves = true;
  const gold = mat('#c9a64a', { metalness: 0.8, roughness: 0.35 });
  put(chestG, new THREE.BoxGeometry(1.3, 0.7, 0.8), wood, 0, 0.35, 0);
  const lid = new THREE.Group();
  const lidMesh = put(lid, new THREE.CylinderGeometry(0.4, 0.4, 1.3, 12, 1, false, 0, Math.PI), wood, 0, 0, 0);
  lidMesh.rotation.z = Math.PI / 2;
  lid.position.set(0, 0.7, 0);
  for (const s of [-0.5, 0.5]) put(chestG, new THREE.BoxGeometry(0.08, 0.74, 0.84), gold, s, 0.36, 0);
  const glow = new GlowLight('#ffd76a', 0, 6, 1.5);
  glow.position.y = 1.2;
  chestG.add(lid, glow);
  chestG.position.set(cx, at(cx, cz), cz);
  g.add(chestG);
  const chest = { x: v.x + cx, z: v.z + cz, r: 0.9, kind: 'chest', village: v.id, open: ruined, unlocked: false, height: 1.2 };
  if (ruined) lid.rotation.x = -1.9;
  solid.push(chest);

  mergeStill(fixed);

  return {
    group: g, solid, chest, standing, posts, tower, beds, work,
    // where the chief keeps to: the seats round the fire and its own hut's door
    chiefSpots: [...work.filter((w) => w.seat), ...beds.filter((b) => b.chief).map((b) => ({ ...b, face: Math.atan2(v.x - b.x, v.z - b.z) }))],
    unlock() { chest.unlocked = true; if (!chest.open) glow.intensity = 3; },
    lock() { chest.unlocked = false; glow.intensity = 0; },
    openChest() { chest.open = true; glow.intensity = 0; lid.rotation.x = -1.9; },
    // `you`: your place; `folk`: the monsters about, who open the doors too
    update(t, you, folk = []) {
      for (const d of doors) {
        let near = !!you && Math.hypot(you.x - d.x, you.z - d.z) < 2.6;
        if (!near) for (const m of folk) if (!m.dead && m.site === v.id && Math.abs(m.x - d.x) < 2.2 && Math.hypot(m.x - d.x, m.z - d.z) < 2.2) { near = true; break; }
        const want = near ? 1.4 : 0;
        if (Math.abs(want - d.open) < 0.005) continue;
        d.open += (want - d.open) * 0.12;
        d.hinge.rotation.y = -d.open;
      }
      if (flame) { flame.scale.y = 1 + Math.sin(t * 9) * 0.12; fireLight.intensity = 1.8 + Math.sin(t * 7) * 0.4; }
      flag.rotation.y = Math.sin(t * 1.7) * 0.25;
      if (chest.unlocked && !chest.open) glow.intensity = 3 + Math.sin(t * 4) * 1.2;
    },
    dispose() {
      // (not the materials merge.js shares between everything merged: they have vertex colours)
      g.traverse((o) => { o.geometry?.dispose(); if (o.material && !o.material.vertexColors) { o.material.map?.dispose?.(); o.material.dispose(); } });
    },
  };
}
