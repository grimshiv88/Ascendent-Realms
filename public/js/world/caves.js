// Caves: a rocky dome you can walk into through one opening, lit by glowing crystals.
// At the back a shaft leads down into the cave's depths (see depths.js).
import * as THREE from 'three';
import { GlowLight } from './lightpool.js';

const R = 14;        // inner radius in metres
const OPENING = 1.0; // width of the entrance, radians
const DOOR_W = R * Math.sin(OPENING / 2), DOOR_H = 5; // the doorway's half width and height (metres)

// how far the rock bulges out (over 1) or in (under 1) at a point of the dome
const lump = (x, y, z) => 1 + (Math.sin(x * 0.9) * Math.cos(z * 0.8) + Math.sin(y * 1.3 + x * 0.4) * 0.6) * 0.07;

export function buildCave(place) {
  const g = new THREE.Group();
  g.position.set(place.x, place.y - 0.3, place.z);
  // the opening faces `facing` (0 = south, +z); the shell is built with its gap toward local −x
  g.rotation.y = place.facing + Math.PI / 2;

  const rockMat = new THREE.MeshStandardMaterial({ color: '#5a5048', roughness: 1, flatShading: true, side: THREE.DoubleSide });
  rockMat.shadowSide = THREE.BackSide; // (both sides casting made the dome shadow itself in stripes)
  // a whole dome, with only an arched doorway cut low in its front (a gap from floor to top let the
  // sky show through the roof)
  const full = new THREE.SphereGeometry(R, 72, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  let p = full.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = lump(x, y, z);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  const flat = full.toNonIndexed(), fp = flat.attributes.position.array, keep = [];
  for (let t = 0; t < fp.length; t += 9) {
    const cx = (fp[t] + fp[t + 3] + fp[t + 6]) / 3, cy = (fp[t + 1] + fp[t + 4] + fp[t + 7]) / 3 * 0.62, cz = (fp[t + 2] + fp[t + 5] + fp[t + 8]) / 3;
    if (cx < 0 && (cz / DOOR_W) ** 2 + (cy / DOOR_H) ** 2 < 1) continue; // (in the doorway)
    for (let j = 0; j < 9; j++) keep.push(fp[t + j]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  const shell = new THREE.Mesh(geo, rockMat);
  shell.scale.y = 0.62;
  shell.castShadow = true;
  shell.receiveShadow = true;
  g.add(shell);

  // boulders piled around the outside so it reads as a rocky hill, and an arch over the entrance
  const boulder = new THREE.IcosahedronGeometry(1, 1);
  const lumps = []; // [x, z, r, top] of everything solid besides the walls (local), as high as drawn
  for (let i = 0; i < 14; i++) {
    const a = OPENING / 2 + 0.25 + (i / 14) * (Math.PI * 2 - OPENING - 0.5);
    const b = new THREE.Mesh(boulder, rockMat);
    const s = 3 + ((i * 37) % 5);
    b.scale.set(s, s * 0.8, s);
    b.position.set(-Math.cos(a) * (R + 1), s * 0.3, Math.sin(a) * (R + 1));
    b.rotation.set(i, i * 2, i * 3);
    b.castShadow = true;
    g.add(b);
    lumps.push([-Math.cos(a) * (R + 1 + s * 0.4), Math.sin(a) * (R + 1 + s * 0.4), s * 0.6, s * 1.1]); // (kept out of the dome inside)
  }
  // a short rock tunnel through the doorway, with an arch round its outer end
  const DOOR_IN = -Math.sqrt(R * R - (DOOR_H / 0.62) ** 2) + 0.8, DOOR_OUT = -R - 1.5;
  const tunnel = new THREE.Mesh(new THREE.CylinderGeometry(DOOR_W + 0.4, DOOR_W + 0.4, DOOR_IN - DOOR_OUT, 24, 1, true, 0, Math.PI), rockMat);
  tunnel.rotation.z = Math.PI / 2; // (its round side up, running along x)
  tunnel.scale.x = (DOOR_H + 0.4) / (DOOR_W + 0.4); // (a little wider than the cut, so its ragged edge is hidden)
  tunnel.position.set((DOOR_IN + DOOR_OUT) / 2, 0, 0);
  tunnel.receiveShadow = true;
  g.add(tunnel);
  const arch = new THREE.Mesh(new THREE.TorusGeometry(DOOR_W + 0.6, 1.3, 8, 20, Math.PI), rockMat);
  arch.position.set(DOOR_OUT, 0, 0);
  arch.rotation.y = Math.PI / 2;
  arch.scale.y = DOOR_H / DOOR_W;
  arch.castShadow = true;
  g.add(arch);
  // the arch's feet, each side of the way in
  for (const side of [-1, 1]) lumps.push([arch.position.x, side * (DOOR_W + 0.6), 1.5, DOOR_H + 1.3]);
  // a Ruined Dungeon: an old stone gate stands before the way in, its pillars cracked, braziers
  // still burning either side, and fallen blocks lying about
  if (place.ruin) {
    const stone = new THREE.MeshStandardMaterial({ color: '#7a756c', roughness: 0.95, flatShading: true });
    const fire = new THREE.MeshStandardMaterial({ color: '#ff8a3a', emissive: '#ff6a18', emissiveIntensity: 2.2 });
    const gx = DOOR_OUT - 3.5, half = DOOR_W + 2.2;
    for (const side of [-1, 1]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.6, 8, 1.6), stone);
      pillar.position.set(gx, 4, side * half); pillar.rotation.x = side * 0.03; pillar.castShadow = true;
      g.add(pillar);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.7, 2.2), stone);
      cap.position.set(gx, 8.2, side * half); g.add(cap);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.35, 0.6, 8), stone);
      bowl.position.set(gx - 1.6, 1.6, side * (half + 0.4)); g.add(bowl);
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.1, 7), fire);
      flame.position.set(gx - 1.6, 2.4, side * (half + 0.4)); g.add(flame);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.3, 6), stone);
      leg.position.set(gx - 1.6, 0.65, side * (half + 0.4)); g.add(leg);
      lumps.push([gx, side * half, 1.1, 8.6], [gx - 1.6, side * (half + 0.4), 0.7, 2.9]);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2, 1.4, half * 2 + 2.4), stone);
    lintel.position.set(gx, 9.2, 0); lintel.rotation.x = 0.04; lintel.castShadow = true;
    g.add(lintel);
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.2 + (i % 3) * 0.4, 0.8, 1), stone);
      b.position.set(gx - 4 - (i % 3) * 2.2, 0.35, (i < 3 ? -1 : 1) * (half + 2 + (i % 2) * 1.5));
      b.rotation.y = i * 0.9; b.castShadow = true;
      g.add(b);
    }
    const lamp = new GlowLight('#ff7a2a', 30, 18, 1.5);
    lamp.position.set(gx - 2, 3, 0);
    g.add(lamp);
  }

  // glowing crystals inside
  const crystalMat = new THREE.MeshStandardMaterial({ color: '#8fd8ff', emissive: '#3aa0ff', emissiveIntensity: 1.6, roughness: 0.2 });
  for (let i = 0; i < 9; i++) {
    const a = 1 + i * 0.6;
    const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.5, 0), crystalMat);
    c.scale.set(1, 2.2 + (i % 3), 1);
    c.position.set(-Math.cos(a) * (R - 2.5), 0.6, Math.sin(a) * (R - 2.5));
    c.rotation.z = (i % 2 ? 1 : -1) * 0.3;
    g.add(c);
    lumps.push([c.position.x, c.position.z, 0.55, 0.6 + 0.5 * c.scale.y]);
  }
  const glow = new GlowLight('#6ac0ff', 30, 26, 1.5);
  glow.position.set(3, 4, 0);
  g.add(glow);

  // the way down: a dark shaft ringed with rocks at the back of the dome
  const shaft = new THREE.Group();
  shaft.add(new THREE.Mesh(new THREE.CircleGeometry(1.8, 24), new THREE.MeshBasicMaterial({ color: '#030303' })));
  shaft.children[0].rotation.x = -Math.PI / 2;
  shaft.children[0].position.y = 0.32;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const b = new THREE.Mesh(boulder, rockMat);
    b.scale.setScalar(0.45 + (i % 3) * 0.12);
    b.position.set(Math.cos(a) * 2.1, 0.3, Math.sin(a) * 2.1);
    shaft.add(b);
  }
  shaft.position.set(R * 0.5, 0, 0);
  g.add(shaft);

  // walls you can't walk through, with a gap at the entrance
  g.updateMatrixWorld(true);
  const solid = [];
  const v = new THREE.Vector3();
  // (a close row of posts just outside the rock where it comes in furthest, from the feet to over
  // the head: 40 big posts round the middle left the rock half a metre soft where it bulges in
  // between them, as the dome leans in and its lumps come and go. The rock's corners nearest each
  // post are measured: the dome's rows of corners, 5 degrees apart round it)
  const COL = (Math.PI * 2) / 72, ROW = Math.PI / 48;
  const steps = Math.ceil(((Math.PI * 2 - 0.88) * R) / 0.9);
  for (let i = 0; i <= steps; i++) {
    const a = 0.44 + (i / steps) * (Math.PI * 2 - 0.88); // (from the doorway's sides at head height)
    let near = Infinity, far = 0;
    for (const c of [Math.floor(a / COL), Math.ceil(a / COL)]) for (let j = 0; j <= 4; j++) {
      const yl = R * Math.sin(j * ROW), ring = R * Math.cos(j * ROW), ph = c * COL, out = ring * lump(-Math.cos(ph) * ring, yl, Math.sin(ph) * ring);
      near = Math.min(near, out - 0.05);
      if (j < 2) far = Math.max(far, out + 0.05);
    }
    // (and where its foot stands out further than that row reaches, another just inside the foot,
    // for walking up to it from outside)
    for (const at of far - near > 1.1 ? [near + 0.45, far - 0.45] : [near + 0.45]) {
      v.set(-Math.cos(a) * at, 0, Math.sin(a) * at).applyMatrix4(g.matrixWorld);
      solid.push({ x: v.x, z: v.z, r: 0.6, kind: 'wall', height: 9 });
    }
  }
  // the boulders outside, the arch's feet and the crystals are solid too
  for (const [x, z, r, top] of lumps) {
    v.set(x, 0, z).applyMatrix4(g.matrixWorld);
    solid.push({ x: v.x, z: v.z, r, kind: 'wall', height: top });
  }
  const hole = new THREE.Vector3(R * 0.5, 0, 0).applyMatrix4(g.matrixWorld);
  // guards stand just outside the opening, facing out
  const guardSpots = [-3, 0, 3].map((side) => {
    const p = new THREE.Vector3(-R - 5, 0, side).applyMatrix4(g.matrixWorld);
    return { x: p.x, z: p.z, heading: place.facing };
  });
  // just inside the entrance: where you come back up
  const mouth = new THREE.Vector3(-R * 0.4, 0, 0).applyMatrix4(g.matrixWorld);
  return {
    group: g, solid, inside: (x, z) => Math.hypot(x - place.x, z - place.z) < R,
    // keep the camera inside the dome while you are in it, so it never looks through the rock
    clampCam(v) {
      const dx = v.x - place.x, dz = v.z - place.z, d = Math.hypot(dx, dz), max = R - 2;
      if (d > max) { v.x = place.x + (dx / d) * max; v.z = place.z + (dz / d) * max; }
      const r = Math.min(d, max);
      v.y = Math.min(v.y, g.position.y + 0.62 * Math.sqrt(R * R - r * r) * 0.93 - 0.6);
      return v;
    },
    hole: { x: hole.x, z: hole.z }, guardSpots, mouth: { x: mouth.x, z: mouth.z, heading: place.facing },
  };
}
