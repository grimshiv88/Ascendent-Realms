// Things lying on the ground (rules in data/drops.mjs). A thing you drop is thrown from your hand:
// it flies a short arc, tumbling, bounces once and lies where it lands, as its own 3D model (a
// sword, a helmet, a loaf...) or, for things with no model yet, as a small tied cloth bundle.
// Other players' drops come with the server's list; one they have just thrown flies in the same way.
import * as THREE from 'three';
import { ITEMS } from '../data/items.mjs';
import { itemModel } from '../characters/icons.js';
import { THROW } from '../data/drops.mjs';

const FLY = 0.55;   // seconds in the air
const ARC = 0.7;    // metres above the straight line at the top of the throw
const BOUNCE = 0.22; // seconds of the little bounce on landing
const FRESH_MS = 4000; // a drop the list brings that is younger than this was just thrown: show the throw

// one prototype per item (and look), cloned for each drop: the clones share geometry and materials
const protos = new Map();
let bundleParts = null;
function bundle(id) {
  bundleParts ||= {
    sack: new THREE.SphereGeometry(1, 14, 10), neck: new THREE.CylinderGeometry(0.28, 0.4, 0.5, 10), knot: new THREE.SphereGeometry(0.3, 10, 8),
    cloth: new THREE.MeshStandardMaterial({ color: '#8a6a44', roughness: 0.95 }),
    cord: new THREE.MeshStandardMaterial({ color: '#4a3020', roughness: 0.9 }),
    ore: new THREE.MeshStandardMaterial({ color: '#6a6a72', roughness: 0.7, metalness: 0.3 }),
  };
  const P = bundleParts, g = new THREE.Group();
  // ore lies as a lump of rock; everything else as a bundle tied at the top
  if (/_ore$/.test(id)) {
    const rock = new THREE.Mesh(P.sack, P.ore);
    rock.scale.set(0.11, 0.07, 0.09);
    rock.rotation.set(0.3, 0.7, 0.2);
    g.add(rock);
    return g;
  }
  const sack = new THREE.Mesh(P.sack, P.cloth);
  sack.scale.set(0.15, 0.11, 0.13);
  const neck = new THREE.Mesh(P.neck, P.cord);
  neck.scale.setScalar(0.12); neck.position.y = 0.12;
  const knot = new THREE.Mesh(P.knot, P.cloth);
  knot.scale.setScalar(0.12); knot.position.y = 0.17;
  g.add(sack, neck, knot);
  return g;
}
// how big a thing is lying on the ground (metres across), when its model has no real size
const SIZE = { armour: 0.55, food: 0.2 };
function proto(item) {
  const key = `${item.id}|${(item.plus || 0) >= 5 ? 5 : 0}`;
  if (protos.has(key)) return protos.get(key);
  const it = ITEMS[item.id];
  let obj = null;
  try { obj = itemModel(item.id, item.plus || 0); } catch { obj = null; }
  const holder = new THREE.Group();
  if (obj) {
    obj.rotation.set(0, 0, 0);
    // armour lies on its back (a helmet and boots sit as they are), a shield lies face up
    if (it.kind === 'armour' && ['body', 'legs'].includes(it.slot)) obj.rotation.x = -Math.PI / 2;
    if (it.slot === 'shield') obj.rotation.x = -Math.PI / 2;
    if (item.id === 'torch') obj.rotation.z = Math.PI / 2;
    holder.add(obj);
    // weapons are made at their real size; armour and food are made for their pictures: size them
    const box = new THREE.Box3().setFromObject(holder), size = box.getSize(new THREE.Vector3());
    const want = it.kind === 'weapon' ? Math.min(2.4, Math.max(size.x, size.y, size.z)) : item.id === 'torch' ? 0.6 : SIZE[it.kind] || 0.3;
    holder.scale.setScalar(want / Math.max(size.x, size.y, size.z, 1e-3));
  } else holder.add(bundle(item.id));
  // its lowest point on the ground, its middle over the spot
  const box = new THREE.Box3().setFromObject(holder), c = box.getCenter(new THREE.Vector3());
  const root = new THREE.Group();
  holder.position.set(-c.x, -box.min.y, -c.z);
  root.add(holder);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  protos.set(key, root);
  return root;
}

export function createDrops({ scene, groundAt }) {
  const shown = new Map(); // key (server id, or 'local:n' while the server hasn't answered) -> drop
  let localN = 0;

  function place(d, item, at) {
    const obj = proto(item).clone();
    obj.rotation.y = d.h + (Math.random() - 0.5) * 1.2;
    obj.position.set(at.x, at.y, at.z);
    scene.add(obj);
    d.obj = obj;
    d.rest = obj.rotation.y;
  }
  // a flight from `from` to the spot (x, y, z)
  function fly(d, from) {
    d.fly = { from: from.clone(), to: new THREE.Vector3(d.x, d.y, d.z), t: 0, spin: new THREE.Vector3((Math.random() - 0.5) * 9, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 9) };
  }
  function add(key, row, from = null) {
    // (kept a few seconds even if a list leaves it out: that list may be older than the drop)
    const d = { key, id: row.id ?? null, x: row.x, y: groundAt(row.x, row.z, row.y + 1), z: row.z, h: row.h || 0, item: row.item, hidden: false, keepUntil: Date.now() + 6000 };
    place(d, row.item, from || d);
    if (from) fly(d, from);
    shown.set(key, d);
    return d;
  }
  function drop(d) {
    if (!d) return;
    scene.remove(d.obj);
    shown.delete(d.key);
  }

  return {
    // you threw it: from your hand at `from` (a Vector3) to (x, y, z) in front of you. Gives back a
    // key; tell `confirm` the server's drop (or `cancel` if the server said no)
    throwLocal(item, from, at, h) {
      const key = `local:${++localN}`;
      add(key, { ...at, h, item }, from);
      return key;
    },
    confirm(key, row) {
      const d = shown.get(key);
      if (!d) return;
      shown.delete(key);
      d.key = row.id; d.id = row.id;
      shown.set(row.id, d);
    },
    cancel(key) { drop(shown.get(key)); },
    // another player just threw it (heard live): fly it from their hand
    thrown(row, from) {
      if (shown.has(row.id)) return;
      add(row.id, row, from);
    },
    // the drops the server says lie close by: new ones appear, ones that are gone disappear
    show(list) {
      const now = Date.now(), seen = new Set();
      for (const row of list) {
        seen.add(row.id);
        if (shown.has(row.id)) continue;
        // just thrown (by someone whose throw wasn't heard live): a short throw from in front of them
        let from = null;
        if (now - row.at < FRESH_MS) {
          const y = groundAt(row.x, row.z, row.y + 1);
          from = new THREE.Vector3(row.x - Math.sin(row.h) * THROW, y + 1.2, row.z - Math.cos(row.h) * THROW);
        }
        add(row.id, row, from);
      }
      // (one you threw a moment ago may not be in this list yet)
      for (const d of [...shown.values()]) if (d.id != null && !seen.has(d.id) && !d.fly && !(d.keepUntil > now)) drop(d);
    },
    // it was picked up, eaten or carried off
    remove(id) { drop(shown.get(id)); },
    // hidden while the server answers a pick-up (and back if someone else got it first)
    hide(id, on) { const d = shown.get(id); if (d) { d.hidden = on; d.obj.visible = !on; } },
    // the nearest one lying within r metres (not one still flying, nor one being picked up)
    nearest(x, z, r) {
      let best = null, bd = r;
      for (const d of shown.values()) {
        if (d.id == null || d.fly || d.hidden) continue;
        const k = Math.hypot(d.x - x, d.z - z);
        if (k < bd) { bd = k; best = d; }
      }
      return best;
    },
    // every drop lying still on the ground (for hungry animals and greedy monsters)
    lying: () => [...shown.values()].filter((d) => d.id != null && !d.fly && !d.hidden),
    update(dt) {
      for (const d of shown.values()) {
        const f = d.fly;
        if (!f) continue;
        f.t += dt;
        const o = d.obj;
        if (f.t < FLY) {
          const k = f.t / FLY;
          o.position.lerpVectors(f.from, f.to, k);
          o.position.y += Math.sin(k * Math.PI) * ARC;
          o.rotation.x += f.spin.x * dt; o.rotation.y += f.spin.y * dt; o.rotation.z += f.spin.z * dt;
        } else if (f.t < FLY + BOUNCE) {
          // lands, hops up a little and settles flat
          const k = (f.t - FLY) / BOUNCE;
          o.position.copy(f.to);
          o.position.y += Math.sin(k * Math.PI) * 0.09;
          o.rotation.x *= 0.6; o.rotation.z *= 0.6;
        } else {
          o.position.copy(f.to);
          o.rotation.set(0, d.rest, 0);
          d.fly = null;
        }
      }
    },
    get count() { return shown.size; },
  };
}
