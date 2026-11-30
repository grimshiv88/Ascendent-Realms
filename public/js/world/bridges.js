// The bridges across the canyons (rules in data/bridges.mjs): the old ones that were always there and
// the ones players build. Each is drawn as a few instanced meshes (planks, ropes, rails, piers),
// only within sight; its deck is ground you can walk on, and its rails keep you from walking off.
import * as THREE from 'three';
import { BRIDGE_KINDS, OLD_BRIDGES, SEE_BRIDGES, bridgeLength, deckY, deckAt } from '../data/bridges.mjs';
import { heightAt } from '../data/world-layout.mjs';

const DROP = SEE_BRIDGES + 300; // (taken down this far away)
const BOX = new THREE.BoxGeometry(1, 1, 1);
let mats = null;
const matsOf = () => (mats ||= {
  wood: new THREE.MeshStandardMaterial({ color: '#8a6440', roughness: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: '#5a3f27', roughness: 0.95 }),
  rope: new THREE.MeshStandardMaterial({ color: '#b39a6a', roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ color: '#b8ab95', roughness: 0.95 }),
  stoneDark: new THREE.MeshStandardMaterial({ color: '#9a8d7a', roughness: 1 }),
});
// how the bridge you plan shows: green if it can go there, red if not
export const GHOST = {
  ok: new THREE.MeshStandardMaterial({ color: '#5fe07a', transparent: true, opacity: 0.5, depthWrite: false }),
  bad: new THREE.MeshStandardMaterial({ color: '#ff5040', transparent: true, opacity: 0.5, depthWrite: false }),
};

// The meshes of one bridge, and the posts of its rails (for the colliders). With `look`, everything
// in that one material (the see-through plan).
export function buildBridge(b, look = null) {
  const len = bridgeLength(b), k = BRIDGE_KINDS[b.kind], w = k.width;
  const parts = new Map(); // material name -> list of matrices
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
  const slope = (t) => (deckY(b, Math.min(1, t + 0.002)) - deckY(b, Math.max(0, t - 0.002))) / ((Math.min(1, t + 0.002) - Math.max(0, t - 0.002)) * len);
  // a box `sx` wide (across), `sy` high and `sz` long (along the bridge), its middle at u metres along,
  // v across and height y, tilted with the deck (or upright)
  const put = (mat, u, v, y, sx, sy, sz, tilt = true) => {
    e.set(tilt ? -Math.atan(slope(u / len)) : 0, 0, 0);
    m4.compose(p.set(v, y, u), q.setFromEuler(e), s.set(sx, sy, sz));
    if (!parts.has(mat)) parts.set(mat, []);
    parts.get(mat).push(m4.clone());
  };
  const y = (u) => deckY(b, Math.max(0, Math.min(1, u / len)));
  const ground = (u, v) => heightAt(b.x1 + ((b.x2 - b.x1) * u) / len + v * ((b.z2 - b.z1) / len), b.z1 + ((b.z2 - b.z1) * u) / len - v * ((b.x2 - b.x1) / len));
  const rails = []; // [u, v] of each rail post, for what stops you
  const side = w / 2;

  if (b.kind === 'rope') {
    for (let u = 0.2; u < len; u += 0.45) put('wood', u, 0, y(u) - 0.04, w, 0.06, 0.34);
    for (let u = 0.5; u < len; u += 1) for (const v of [-side, side]) {
      put('rope', u, v, y(u) - 0.06, 0.06, 0.06, 1.02); // the ropes under the planks
      put('rope', u, v, y(u) + 1.0, 0.05, 0.05, 1.02); // the hand ropes
    }
    for (let u = 1.5; u < len - 1; u += 1.5) for (const v of [-side, side]) put('rope', u, v, y(u) + 0.5, 0.025, 1.0, 0.025, false);
    for (const u of [0, len]) for (const v of [-side - 0.1, side + 0.1]) put('dark', u, v, y(u) + 0.55, 0.18, 1.6, 0.18, false);
  } else if (b.kind === 'timber') {
    for (let u = 0.25; u < len; u += 0.5) put('wood', u, 0, y(u) - 0.05, w, 0.08, 0.46);
    for (let u = 1; u < len; u += 2) for (const v of [-side + 0.15, side - 0.15]) put('dark', u, v, y(u) - 0.28, 0.25, 0.35, 2.04); // the beams under the deck
    for (let u = 0; u <= len; u += 2) for (const v of [-side, side]) put('dark', u, v, y(u) + 0.5, 0.14, 1.1, 0.14, false);
    for (let u = 1; u < len; u += 2) for (const v of [-side, side]) put('wood', u, v, y(u) + 1.02, 0.1, 0.1, 2.04);
    // tall legs down to the canyon floor, every dozen metres
    for (let u = 12; u < len - 6; u += 12) {
      const top = y(u) - 0.45, g = Math.min(ground(u, -side), ground(u, side));
      if (top - g < 1.5) continue;
      for (const v of [-side + 0.2, side - 0.2]) put('dark', u, v, (top + g - 2) / 2, 0.4, top - g + 2, 0.4, false);
      put('dark', u, 0, top - 0.6, w, 0.25, 0.25, false); // a cross beam
    }
  } else {
    for (let u = 1; u < len; u += 2) {
      put('stone', u, 0, y(u) - 0.3, w, 0.6, 2.02);
      for (const v of [-side + 0.18, side - 0.18]) put('stoneDark', u, v, y(u) + 0.4, 0.36, 0.8, 2.02);
    }
    // great piers down to the canyon floor
    const n = Math.max(1, Math.round(len / 28));
    for (let i = 1; i < n; i++) {
      const u = (i / n) * len, top = y(u) - 0.6, g = Math.min(ground(u, -side), ground(u, side));
      if (top - g < 2) continue;
      put('stoneDark', u, 0, (top + g - 3) / 2, w + 0.8, top - g + 3, 3.2, false);
    }
  }
  if (b.kind !== 'rope') for (let u = 1.5; u < len - 1; u += 1.2) for (const v of [-side, side]) rails.push([u, v]);
  else for (let u = 1.5; u < len - 1; u += 1.2) for (const v of [-side - 0.05, side + 0.05]) rails.push([u, v]);

  const group = new THREE.Group();
  group.position.set(b.x1, 0, b.z1);
  group.rotation.y = Math.atan2(b.x2 - b.x1, b.z2 - b.z1);
  const all = matsOf();
  for (const [name, list] of parts) {
    const mesh = new THREE.InstancedMesh(BOX, look || all[name], list.length);
    list.forEach((mx, i) => mesh.setMatrixAt(i, mx));
    mesh.castShadow = !look; mesh.receiveShadow = !look;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  group.updateMatrixWorld(true);
  const ux = (b.x2 - b.x1) / len, uz = (b.z2 - b.z1) / len;
  const solid = rails.map(([u, v]) => ({ x: b.x1 + ux * u + uz * v, z: b.z1 + uz * u - ux * v, r: 0.22, kind: 'wall', y: y(u) - 0.3, height: 1.5 }));
  return { group, solid };
}

export function createBridges({ scene, colliders }) {
  let list = OLD_BRIDGES.slice(); // the old ones and everyone's
  const built = new Map(); // bridge id -> { group, solid }
  let close = []; // the bridges you are on or next to (checked for the deck every step)
  let last = null;
  const dispose = (id) => {
    const have = built.get(id);
    if (!have) return;
    scene.remove(have.group); colliders.remove(have.solid);
    have.group.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
    built.delete(id);
  };
  const mid = (b) => ({ x: (b.x1 + b.x2) / 2, z: (b.z1 + b.z2) / 2 });
  return {
    // everyone's bridges ([{ id, kind, x1, z1, y1, x2, z2, y2, by, mine }]) as the server has them
    setList(mine) {
      const want = new Set(mine.map((b) => b.id));
      for (const id of [...built.keys()]) if (!String(id).startsWith('old') && !want.has(id)) dispose(id);
      list = OLD_BRIDGES.concat(mine);
      last = null;
    },
    all: () => list,
    // build the bridges in sight of (x, z) and take down the far ones (checked as you move)
    update(x, z) {
      if (last && Math.abs(last.x - x) + Math.abs(last.z - z) < 25) return;
      last = { x, z };
      close = [];
      for (const b of list) {
        const c = mid(b), d = Math.hypot(c.x - x, c.z - z), len = bridgeLength(b);
        if (d > DROP + len / 2) dispose(b.id);
        else if (d < SEE_BRIDGES && !built.has(b.id)) {
          const made = buildBridge(b);
          scene.add(made.group); colliders.add(made.solid);
          built.set(b.id, made);
        }
        if (d < len / 2 + 60) close.push(b);
      }
    },
    // standing on a bridge: its deck's height there (the highest, if two cross)
    deckAt(x, z) {
      let top;
      for (const b of close) { const y = deckAt(b, x, z); if (y !== undefined && (top === undefined || y > top)) top = y; }
      return top;
    },
    // the bridge you stand on or beside (within r metres of its line), for taking your own down
    near(x, z, r = 4) {
      for (const b of close) {
        const len = bridgeLength(b), ux = (b.x2 - b.x1) / len, uz = (b.z2 - b.z1) / len;
        const u = (x - b.x1) * ux + (z - b.z1) * uz, v = (z - b.z1) * ux - (x - b.x1) * uz;
        if (u > -r && u < len + r && Math.abs(v) < BRIDGE_KINDS[b.kind].width / 2 + r) return b;
      }
      return null;
    },
    dispose() { for (const id of [...built.keys()]) dispose(id); close = []; },
  };
}
