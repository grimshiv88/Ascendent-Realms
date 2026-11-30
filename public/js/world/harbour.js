// The harbours (where they stand and their ground plan: data/boats.mjs). Each is built when you
// come near and taken down when you are far away: a stone quay, a long pier on piles with a T at
// its end, a low jetty for small boats, a marina of finger piers with your own berthed boats, the
// Shipwright's yard (a closed shed full of boat work) with a hull on the stocks by the slipway, the
// Harbour Master's office, warehouses, a lighthouse, a crane, the quay's working clutter, and boats
// at their moorings.
import * as THREE from 'three';
import { HARBOURS, QUAY, PIER, JETTY, SPOT, HARBOUR_R, FINGERS, FINGER, BOATS, harbourPoint, harbourPlan, berthSlot } from '../data/boats.mjs';
import { ITEMS } from '../data/items.mjs';
import { mergeStill } from './merge.js';
import { buildBoat, buildFrame, poseBoat } from './boats.js';
import { twoFacedSign } from './farms.js';
import { buildCharacter } from '../characters/model.js';
import { wearGear } from '../characters/gear.js';
import { lazyCharacter } from '../characters/crowd.js';

const SEE = 900, DROP = 1200;   // a harbour is built this close, and taken down further away
const SLIP = { u: 48, w: 7, v1: 30, low: -1.6 }; // the slipway, from the quay's edge down into the water
const STEP = 0.8;               // (how high a step you take onto a deck without climbing: as in world.js)
const WALL_PAD = 0.3;           // (a body's own width, past the stone face or a deck's edge)
const TALK = 3.2;               // how close you stand to the Shipwright or the Harbour Master
const ROOF = { heart: '#8a3a2a', peaks: '#3c3a40', warrens: '#7a4a2e', fae: '#2f6f6a', mire: '#4a5a34', frost: '#5a6a78', sun: '#b08a4a' };

// ---------- stone and timber ----------
let MATS = null;
function blocks(rows, cols, mortar) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = mortar; g.fillRect(0, 0, 256, 256);
  const h = 256 / rows, w = 256 / cols;
  for (let r = 0; r < rows; r++) for (let k = -1; k < cols; k++) {
    const v = 150 + ((r * 31 + k * 17 + r * k * 7) % 9) * 9;
    g.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
    g.fillRect(k * w + (r % 2 ? w / 2 : 0) + 2, r * h + 2, w - 4, h - 4);
  }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${0.02 + (i % 5) * 0.012})`; g.fillRect((i * 53) % 256, (i * 97) % 256, 2 + (i % 3), 2); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function planks() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let r = 0; r < 4; r++) {
    const v = 190 + ((r * 5) % 4) * 14;
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, r * 32, 128, 32);
    g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(0, r * 32, 128, 2);
    for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect((i * 41 + r * 13) % 128, r * 32 + 4 + ((i * 7) % 24), 40, 1); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function mats() {
  if (MATS) return MATS;
  const wood = planks();
  const m = (color, map = null, rough = 0.9, metal = 0) => new THREE.MeshStandardMaterial({ color, map, roughness: rough, metalness: metal });
  MATS = {
    stone: m('#8d8a82', blocks(6, 3, '#4a4842')), paving: m('#a09c92', blocks(5, 5, '#5a574f')),
    deck: m('#8f7a5c', wood), timber: m('#6a4c30', wood), dark: m('#3a2a1c', wood), plaster: m('#d6ceb8'), pile: m('#3d3226'),
    iron: m('#2e2e33', null, 0.55, 0.7), rope: m('#b9a67c'), net: new THREE.MeshStandardMaterial({ color: '#5a6a5a', roughness: 1, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: '#f1c66a', emissive: '#c8892a', emissiveIntensity: 0.9, roughness: 0.4 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#fff2c0', emissive: '#ffd070', emissiveIntensity: 2.4, roughness: 0.3 }),
    white: m('#e6e2d6', blocks(8, 4, '#b8b4a8')), cloth: m('#e4dcc6'), fish: m('#b8b2a0', null, 0.5, 0.2), leaf: m('#4f7a3a'), water: m('#2f5a6a', null, 0.15), band: m('#9a2f26'),
    roofs: Object.fromEntries(Object.entries(ROOF).map(([k, c]) => [k, m(c, wood, 0.85)])),
  };
  return MATS;
}
// a box whose texture repeats every `tile` metres on every face (not stretched over the whole box)
function tiled(w, h, d, tile) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g;
}
function add(parent, geo, mat, x, y, z) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
const slab = (p, mat, w, h, d, x, y, z, tile = 2.4) => add(p, tiled(w, h, d, tile), mat, x, y, z);
const post = (p, mat, x, y0, y1, z, r = 0.16, sides = 8) => add(p, new THREE.CylinderGeometry(r, r, y1 - y0, sides), mat, x, (y0 + y1) / 2, z);

// a lamp on an iron post
function lampPost(g, M, x, y, z) {
  post(g, M.iron, x, y, y + 3.2, z, 0.06, 6);
  add(g, new THREE.BoxGeometry(0.5, 0.05, 0.05), M.iron, x + 0.22, y + 3.2, z);
  add(g, new THREE.CylinderGeometry(0.13, 0.16, 0.34, 6), M.lamp, x + 0.44, y + 2.95, z);
  add(g, new THREE.ConeGeometry(0.2, 0.16, 6), M.iron, x + 0.44, y + 3.2, z);
}
// a closed gable end: a board-thick triangle of the wall's own boards (or plaster), seen from
// inside and out, its planks the same size as the walls' (its uv is in metres: scaled to 1.6 m)
function gable(g, wall, w, rise, x, y, z) {
  const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]);
  const geo = new THREE.ExtrudeGeometry(tri, { depth: 0.14, bevelEnabled: false }), uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 1.6, uv.getY(i) / 1.6);
  geo.translate(0, 0, -0.07);
  return add(g, geo, wall, x, y, z);
}
// the roof over a house: two slopes meeting at a ridge along its length, the gable ends closed
function roofOver(g, M, roof, wall, { x, z, w, d, h }) {
  const y = QUAY.top, rise = w * 0.32, run = Math.hypot(w / 2 + 0.5, rise);
  for (const sx of [-1, 1]) {
    const r = slab(g, roof, run, 0.14, d + 0.9, x + sx * (w / 4 + 0.2), y + h + rise / 2, z, 1.2);
    r.rotation.z = -sx * Math.atan2(rise, w / 2 + 0.5);
  }
  add(g, new THREE.BoxGeometry(0.26, 0.26, d + 1), M.dark, x, y + h + rise - 0.02, z); // the ridge board
  for (const sz of [-1, 1]) gable(g, wall, w, rise, x, y + h, z + sz * (d / 2 - 0.06));
  return rise;
}
// a house with a pitched roof: plaster or timber walls, a door and lit windows on its front (+z)
function house(g, M, roof, { x, z, w, d, h, wall }) {
  const y = QUAY.top;
  slab(g, wall, w, h, d, x, y + h / 2, z, 2);
  add(g, new THREE.BoxGeometry(1.1, 2.1, 0.12), M.dark, x, y + 1.05, z + d / 2 + 0.02);
  for (const sx of [-1, 1]) { add(g, new THREE.BoxGeometry(0.9, 0.9, 0.1), M.glass, x + sx * w * 0.3, y + 1.7, z + d / 2 + 0.02); add(g, new THREE.BoxGeometry(1.1, 0.1, 0.16), M.dark, x + sx * w * 0.3, y + 1.2, z + d / 2 + 0.04); }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(0.22, h, 0.22), M.dark, x + sx * (w / 2), y + h / 2, z + sz * (d / 2));
  roofOver(g, M, roof, wall, { x, z, w, d, h });
}
// a warehouse: a house with wide loading doors (shut) on its front, a hoist beam and pulley over
// them with a crate on the rope, and goods waiting by the doors
function warehouse(g, M, roof, spec) {
  const { x, z, w, d, h } = spec, y = QUAY.top, fz = z + d / 2;
  house(g, M, roof, spec);
  for (const sx of [-1, 1]) {
    slab(g, M.dark, 1.5, 2.8, 0.14, x + sx * 0.78, y + 1.4, fz + 0.06, 1.2);
    const brace = add(g, new THREE.BoxGeometry(0.1, 3.1, 0.06), M.timber, x + sx * 0.78, y + 1.4, fz + 0.15);
    brace.rotation.z = sx * 0.5;
  }
  add(g, new THREE.BoxGeometry(0.24, 0.24, 1.8), M.dark, x, y + h + 0.5, fz + 0.7);
  add(g, new THREE.CylinderGeometry(0.16, 0.16, 0.12, 10), M.iron, x, y + h + 0.3, fz + 1.4).rotation.x = Math.PI / 2;
  post(g, M.rope, x, y + 1.6, y + h + 0.3, fz + 1.4, 0.025, 4);
  add(g, tiled(0.8, 0.8, 0.8, 0.8), M.timber, x, y + 1.2, fz + 1.4);
  for (const [dx, dz, s] of [[-w / 2 + 1, 1.2, 0.9], [-w / 2 + 1.9, 1.1, 0.7], [-w / 2 + 1.3, 1.1, 0.6]]) add(g, tiled(s, s, s, 0.8), M.timber, x + dx, y + s / 2 + (s < 0.65 ? 0.9 : 0), fz + dz);
  for (const dx of [w / 2 - 1, w / 2 - 1.8]) { add(g, new THREE.CylinderGeometry(0.34, 0.3, 0.9, 10), M.timber, x + dx, y + 0.45, fz + 0.9); add(g, new THREE.TorusGeometry(0.34, 0.025, 4, 12), M.iron, x + dx, y + 0.62, fz + 0.9).rotation.x = Math.PI / 2; }
  return [[x - w / 2 + 1.4, fz + 1.15, 0.9], [x + w / 2 - 1.4, fz + 0.9, 0.8], [x, fz + 1.4, 0.45]];
}

// The Shipwright's yard: a closed timber shed, open across most of its front with its big doors
// swung back, a plank floor, and inside the work of a boat yard: a small boat upturned on trestles
// for caulking, benches with tools, a rack of tools on the wall, planks racked along one wall, a
// steam box with its boiler for bending planks, ribs, oars, pitch, rope, sailcloth and shavings.
// Gives back the circles that are solid inside it (in the harbour's own u, v).
const YARD = { x: 28, z: -23, w: 14, d: 11, h: 3.8, gap: 9 }; // (the doorway across its front is `gap` wide)
function shipwrightYard(g, M, roof) {
  const { x, z, w, d, h, gap } = YARD, y = QUAY.top, fz = z + d / 2, bz = z - d / 2, solid = [];
  const box = (mat, bw, bh, bd, bx, by, bzz, tile = 1.2) => slab(g, mat, bw, bh, bd, bx, by, bzz, tile);
  const keep = (u, v, r, height = 2.4) => solid.push([u, v, r, height]);
  // the floor, the walls (back, two ends, and the front each side of the doorway) and the posts
  box(M.deck, w - 0.2, 0.04, d - 0.2, x, y + 0.02, z, 1.3);
  box(M.timber, w, h, 0.2, x, y + h / 2, bz + 0.1, 1.6);
  const side = (w - gap) / 2;
  for (const sx of [-1, 1]) {
    box(M.timber, 0.2, h, d, x + sx * (w / 2 - 0.1), y + h / 2, z, 1.6);
    box(M.timber, side, h, 0.2, x + sx * (w / 2 - side / 2), y + h / 2, fz - 0.1, 1.6);
    // two small windows in each end wall, inside and out
    for (const dz of [-2.4, 1.6]) for (const sd of [-1, 1]) add(g, new THREE.BoxGeometry(0.06, 0.8, 1), M.glass, x + sx * (w / 2 - 0.1 + sd * 0.12), y + 2, z + dz);
    for (const dz of [-2.4, 1.6]) add(g, new THREE.BoxGeometry(0.3, 0.1, 1.2), M.dark, x + sx * (w / 2 - 0.1), y + 1.55, z + dz);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(0.26, h, 0.26), M.dark, x + sx * (w / 2), y + h / 2, z + sz * (d / 2));
  for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(0.26, h, 0.26), M.dark, x + sx * (gap / 2 + 0.13), y + h / 2, fz);
  add(g, new THREE.BoxGeometry(w, 0.32, 0.3), M.dark, x, y + h - 0.16, fz); // the lintel over the doorway
  // the two big doors, swung right back
  for (const sx of [-1, 1]) {
    const door = new THREE.Group();
    door.position.set(x + sx * (gap / 2 + 0.2), y, fz + 0.15);
    door.rotation.y = sx * -1.42; // (opened out a little past square)
    slab(door, M.timber, gap / 2 - 0.1, h - 0.5, 0.12, sx * (gap / 4), (h - 0.5) / 2, 0, 1.6);
    for (const yy of [0.5, h - 1]) add(door, new THREE.BoxGeometry(gap / 2 - 0.2, 0.16, 0.06), M.dark, sx * (gap / 4), yy, 0.09);
    g.add(door);
    for (const k of [0.25, 0.5, 0.75, 0.97]) keep(x + sx * (gap / 2 + 0.2 + 0.15 * k * gap / 2), fz + 0.15 + 0.99 * k * gap / 2, 0.3, 3.4);
  }
  // the roof, with tie beams, a king post and the ridge seen from below
  const rise = roofOver(g, M, roof, M.timber, YARD);
  for (const dz of [-d / 2 + 0.6, 0, d / 2 - 0.6]) {
    add(g, new THREE.BoxGeometry(w - 0.3, 0.22, 0.2), M.dark, x, y + h - 0.12, z + dz);
    add(g, new THREE.BoxGeometry(0.18, rise, 0.18), M.dark, x, y + h + rise / 2, z + dz);
  }
  // a lantern hanging from the middle tie beam
  post(g, M.iron, x, y + h - 0.9, y + h - 0.2, z, 0.015, 4);
  add(g, new THREE.CylinderGeometry(0.12, 0.15, 0.32, 6), M.lamp, x, y + h - 1.05, z);
  add(g, new THREE.ConeGeometry(0.18, 0.14, 6), M.iron, x, y + h - 0.84, z);

  // a small boat upturned on two trestles in the middle, being caulked: a planked hull, its keel up
  const hull = add(g, new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.deck, x - 1.4, y + 1.11, z + 0.4);
  hull.scale.set(0.85, 0.55, 2.4);
  add(g, new THREE.BoxGeometry(0.12, 0.12, 3), M.dark, x - 1.4, y + 1.68, z + 0.4); // her keel
  for (const dz of [-1.1, 1.9]) {
    add(g, new THREE.BoxGeometry(2, 0.14, 0.18), M.timber, x - 1.4, y + 1.04, z + dz);
    for (const sx of [-1, 1]) { const leg = add(g, new THREE.BoxGeometry(0.1, 1.1, 0.1), M.timber, x - 1.4 + sx * 0.75, y + 0.5, z + dz); leg.rotation.z = sx * 0.22; }
  }
  keep(x - 1.4, z - 1.6, 0.9); keep(x - 1.4, z + 0.4, 0.95); keep(x - 1.4, z + 2.4, 0.9);
  // a pot of hot pitch and a mop for the seams beside her
  add(g, new THREE.CylinderGeometry(0.26, 0.22, 0.36, 10), M.iron, x + 0.2, y + 0.18, z + 2.6);
  add(g, new THREE.CylinderGeometry(0.22, 0.22, 0.02, 10), M.pile, x + 0.2, y + 0.35, z + 2.6);
  const mop = post(g, M.timber, x + 0.25, y + 0.2, y + 1.3, z + 2.65, 0.025, 4); mop.rotation.z = 0.35;

  // the long workbench along the back wall, with a vice, planes, a saw, a mallet and chisels
  const bench = (bx, bzz, len) => {
    box(M.timber, len, 0.12, 0.9, bx, y + 0.92, bzz, 1.3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(0.1, 0.9, 0.1), M.dark, bx + sx * (len / 2 - 0.15), y + 0.45, bzz + sz * 0.35);
    add(g, new THREE.BoxGeometry(len - 0.3, 0.06, 0.7), M.dark, bx, y + 0.25, bzz); // the shelf underneath
  };
  bench(x + 1.5, bz + 0.65, 5); keep(x + 0.2, bz + 0.65, 0.6); keep(x + 2.8, bz + 0.65, 0.6);
  add(g, new THREE.BoxGeometry(0.22, 0.2, 0.3), M.iron, x + 3.7, y + 1.08, bz + 1.05); // the vice
  for (const dx of [-0.4, 0.3]) add(g, new THREE.BoxGeometry(0.42, 0.1, 0.1), M.dark, x + dx, y + 1.03, bz + 0.6);       // planes
  const saw = add(g, new THREE.BoxGeometry(0.75, 0.01, 0.18), M.iron, x + 1.6, y + 0.985, bz + 0.6); saw.rotation.y = 0.3;
  add(g, new THREE.BoxGeometry(0.14, 0.04, 0.12), M.timber, x + 1.22, y + 0.99, bz + 0.72).rotation.y = 0.3;
  add(g, new THREE.CylinderGeometry(0.09, 0.09, 0.22, 8), M.timber, x + 2.3, y + 1.07, bz + 0.5).rotation.z = Math.PI / 2;
  add(g, new THREE.BoxGeometry(0.04, 0.03, 0.4), M.timber, x + 2.3, y + 1.0, bz + 0.75);
  for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(0.03, 0.02, 0.24), i % 2 ? M.iron : M.timber, x + 2.8 + i * 0.07, y + 0.99, bz + 0.65);
  // shavings curled on the floor under and round it
  for (let i = 0; i < 9; i++) { const s = add(g, new THREE.SphereGeometry(0.22, 6, 4), M.rope, x - 0.5 + (i * 0.71) % 4.4, y + 0.03, bz + 1.1 + (i * 0.37) % 0.9); s.scale.set(1.3, 0.18, 1); s.castShadow = false; }
  // the tool rack on the back wall: a board with pegs and tools hung on it (saw, adze, axe, auger)
  box(M.dark, 3.6, 1, 0.06, x - 3.4, y + 2, bz + 0.24, 1);
  for (let i = 0; i < 6; i++) {
    const tx = x - 4.9 + i * 0.6;
    add(g, new THREE.CylinderGeometry(0.025, 0.025, 0.14, 4), M.timber, tx, y + 2.35, bz + 0.33).rotation.x = Math.PI / 2;
    add(g, new THREE.BoxGeometry(0.04, 0.6, 0.03), M.timber, tx, y + 2.02, bz + 0.33);
    if (i % 3 === 0) add(g, new THREE.BoxGeometry(0.2, 0.36, 0.01), M.iron, tx + 0.08, y + 1.9, bz + 0.35);
    else if (i % 3 === 1) add(g, new THREE.BoxGeometry(0.16, 0.08, 0.06), M.iron, tx, y + 1.74, bz + 0.36);
    else add(g, new THREE.CylinderGeometry(0.02, 0.02, 0.3, 4), M.iron, tx, y + 1.65, bz + 0.36);
  }
  // planks racked along the left end wall on iron brackets, long ones leaning against it too
  for (let r = 0; r < 3; r++) {
    for (const dz of [-3.6, -0.4, 2.8]) add(g, new THREE.BoxGeometry(0.5, 0.05, 0.06), M.iron, x - w / 2 + 0.45, y + 0.6 + r * 0.7, z + dz);
    for (let k = 0; k < 4; k++) add(g, new THREE.BoxGeometry(0.3, 0.05, 8.2), k % 2 ? M.timber : M.deck, x - w / 2 + 0.35 + (k % 2) * 0.05, y + 0.66 + r * 0.7 + k * 0.06, z - 0.4);
  }
  for (let k = 0; k < 4; k++) { const p = add(g, new THREE.BoxGeometry(0.22, 3.2, 0.05), M.deck, x - w / 2 + 0.5, y + 1.55, bz + 0.6 + k * 0.3); p.rotation.z = -0.18; }
  for (let i = 0; i <= 4; i++) keep(x - w / 2 + 0.6, z - 4.5 + i * 2.1, 0.45);
  // the steam box along the right end wall, with its boiler on a stone hearth (embers under it)
  box(M.dark, 0.6, 0.6, 5, x + w / 2 - 0.65, y + 1.1, z - 0.5, 1);
  for (const dz of [-2.6, 1.6]) for (const sd of [-1, 1]) add(g, new THREE.BoxGeometry(0.1, 0.8, 0.1), M.timber, x + w / 2 - 0.65 + sd * 0.22, y + 0.4, z + dz);
  box(M.stone, 1, 0.5, 1, x + w / 2 - 0.75, y + 0.25, z + 3, 1);
  add(g, new THREE.BoxGeometry(0.5, 0.12, 0.08), M.lamp, x + w / 2 - 0.75, y + 0.18, z + 2.48);
  add(g, new THREE.CylinderGeometry(0.4, 0.4, 0.8, 12), M.iron, x + w / 2 - 0.75, y + 0.9, z + 3);
  post(g, M.iron, x + w / 2 - 0.75, y + 1.3, y + 1.6, z + 3, 0.06, 6);
  const pipe = post(g, M.iron, x + w / 2 - 0.7, y + 1.4, y + 2.4, z + 2.3, 0.05, 6); pipe.rotation.x = 0.9;
  for (let i = 0; i <= 3; i++) keep(x + w / 2 - 0.7, z - 2.8 + i * 1.6, 0.5); keep(x + w / 2 - 0.75, z + 3, 0.65);
  // ribs cut to shape, stood against the back wall, and oars leaning in the corner
  for (let i = 0; i < 4; i++) {
    const rib = add(g, new THREE.TorusGeometry(0.9 - i * 0.08, 0.05, 4, 10, Math.PI / 2), M.timber, x + 4.6 + i * 0.18, y + 0.05, bz + 0.5);
    rib.rotation.y = Math.PI / 2;
  }
  for (let i = 0; i < 3; i++) { const oar = post(g, M.deck, x + w / 2 - 0.5 - i * 0.22, y, y + 2.6, bz + 0.45, 0.035, 5); oar.rotation.x = -0.12; add(g, new THREE.BoxGeometry(0.15, 0.6, 0.03), M.deck, x + w / 2 - 0.5 - i * 0.22, y + 0.35, bz + 0.6); }
  // sawhorses with a plank across them by the doorway
  for (const dx of [2.6, 4.6]) {
    add(g, new THREE.BoxGeometry(0.12, 0.12, 0.9), M.timber, x + dx, y + 0.72, z + 3.2);
    for (const sd of [-1, 1]) for (const sz of [-1, 1]) { const l = add(g, new THREE.BoxGeometry(0.07, 0.78, 0.07), M.timber, x + dx + sd * 0.18, y + 0.37, z + 3.2 + sz * 0.35); l.rotation.z = sd * 0.25; }
  }
  box(M.deck, 3, 0.06, 0.32, x + 3.6, y + 0.81, z + 3.2, 1.3);
  keep(x + 2.9, z + 3.2, 0.55); keep(x + 4.3, z + 3.2, 0.55);
  // pitch barrels, a coil of rope and bolts of sailcloth in the near corner
  for (const [dx, dz] of [[-5.9, 3.6], [-5.2, 4.3]]) { add(g, new THREE.CylinderGeometry(0.34, 0.3, 0.9, 10), M.pile, x + dx, y + 0.45, z + dz); add(g, new THREE.TorusGeometry(0.34, 0.025, 4, 12), M.iron, x + dx, y + 0.62, z + dz).rotation.x = Math.PI / 2; }
  add(g, new THREE.TorusGeometry(0.36, 0.1, 5, 14), M.rope, x - 3.8, y + 0.1, z + 4.2).rotation.x = Math.PI / 2;
  for (let i = 0; i < 3; i++) add(g, new THREE.CylinderGeometry(0.2, 0.2, 1.5, 10), M.cloth, x - 2.6 + (i % 2) * 0.1, y + 0.2 + Math.floor(i / 2) * 0.36, z + 4.1 - (i % 2) * 0.42 - Math.floor(i / 2) * 0.2).rotation.z = Math.PI / 2;
  keep(x - 5.5, z + 4, 0.75);
  // the walls themselves (back, both ends, the front each side of the doorway)
  for (let i = 0; i <= 7; i++) keep(x - w / 2 + 0.4 + i * (w - 0.8) / 7, bz + 0.1, 0.5, 4);
  for (const sx of [-1, 1]) {
    for (let i = 0; i <= 5; i++) keep(x + sx * (w / 2 - 0.1), bz + 0.4 + i * (d - 0.8) / 5, 0.5, 4);
    keep(x + sx * (w / 2 - side / 2), fz - 0.1, 0.55, 4); keep(x + sx * (gap / 2 + 0.13), fz, 0.3, 4);
  }
  return solid;
}

// out on the quay by the slipway: a mast lying on trestles being shaped, a rudder and spare spars
function sparYard(g, M) {
  const y = QUAY.top, mz = -15;
  add(g, new THREE.CylinderGeometry(0.14, 0.24, 9, 10), M.timber, 39, y + 0.95, mz).rotation.z = Math.PI / 2;
  for (const dx of [36, 39, 42]) {
    add(g, new THREE.BoxGeometry(0.16, 0.16, 1.1), M.dark, dx, y + 0.72, mz);
    for (const sd of [-1, 1]) for (const sz of [-1, 1]) { const l = add(g, new THREE.BoxGeometry(0.08, 0.78, 0.08), M.dark, dx + sd * 0.18, y + 0.37, mz + sz * 0.42); l.rotation.z = sd * 0.25; }
  }
  for (let i = 0; i < 8; i++) { const s = add(g, new THREE.SphereGeometry(0.22, 6, 4), M.rope, 36.5 + i * 0.7, y + 0.03, mz + 0.5 - (i % 3) * 0.4); s.scale.set(1.3, 0.18, 1); s.castShadow = false; }
  const rudder = new THREE.Group(); rudder.position.set(44.4, y, -18.2); rudder.rotation.set(0.25, 0.4, 0);
  slab(rudder, M.timber, 0.9, 2.6, 0.1, 0, 1.3, 0, 1); add(rudder, new THREE.BoxGeometry(0.12, 1, 0.12), M.dark, 0.4, 2.9, 0);
  g.add(rudder);
  for (const [dz, dy] of [[0, 0], [0.21, 0], [0.1, 0.17]]) add(g, new THREE.CylinderGeometry(0.09, 0.11, 6, 7), M.deck, 37, y + 0.1 + dy, mz - 1.5 + dz).rotation.z = Math.PI / 2;
  return [[36, mz, 0.6], [39, mz, 0.6], [42, mz, 0.6], [44.4, -18.2, 0.5], [37, mz - 1.5, 0.45]];
}

// a wooden crane at the root of the pier, its jib out over the water and a net of goods on its hook
function crane(g, M) {
  const y = QUAY.top, cx = -9, cz = 2.6;
  post(g, M.dark, cx, y, y + 5.2, cz, 0.22, 8);
  for (let i = 0; i < 4; i++) { const st = add(g, new THREE.BoxGeometry(0.14, 1.8, 0.14), M.timber, cx + Math.cos(i * Math.PI / 2) * 0.55, y + 0.75, cz + Math.sin(i * Math.PI / 2) * 0.55); st.rotation.set(-Math.sin(i * Math.PI / 2) * 0.55, 0, Math.cos(i * Math.PI / 2) * 0.55); }
  const jib = add(g, new THREE.BoxGeometry(0.2, 0.22, 5.6), M.timber, cx, y + 5.6, cz + 1.6); jib.rotation.x = -0.32;
  post(g, M.rope, cx, y + 4.95, y + 6.0, cz + 0.2, 0.02, 4).rotation.x = 1.0;
  post(g, M.rope, cx, y + 2.8, y + 6.4, cz + 4.2, 0.02, 4);
  const net = add(g, new THREE.SphereGeometry(0.55, 8, 6), M.net, cx, y + 2.5, cz + 4.2); net.scale.set(1, 0.8, 1); net.castShadow = false;
  for (let i = 0; i < 3; i++) add(g, tiled(0.42, 0.42, 0.42, 0.42), M.timber, cx - 0.2 + i * 0.2, y + 2.35 + (i % 2) * 0.2, cz + 4.1 + (i % 2) * 0.1);
  add(g, new THREE.CylinderGeometry(0.3, 0.3, 0.5, 10), M.dark, cx + 0.45, y + 1.4, cz).rotation.z = Math.PI / 2; // the winch drum
  return [[cx, cz, 0.85]];
}

// the rest of the quay's working life, so it isn't bare paving: a handcart, benches looking out to
// sea, racks of fish drying, stacked fish traps, a barrel pyramid, a pump and trough, crates waiting
// to be loaded, a tar kettle by the slipway and trees in stone planters along the back.
// Gives back what is solid ([u, v, r] in the harbour's own plan).
function quayLife(g, M) {
  const y = QUAY.top, solid = [];
  const barrel = (u, v, by = y) => { add(g, new THREE.CylinderGeometry(0.34, 0.3, 0.9, 10), M.timber, u, by + 0.45, v); add(g, new THREE.TorusGeometry(0.34, 0.025, 4, 12), M.iron, u, by + 0.62, v).rotation.x = Math.PI / 2; };
  // a handcart with two wheels, its shafts down, a crate and sacks in it
  { const u = -2, v = -14;
    slab(g, M.timber, 1.4, 0.08, 2, u, y + 0.75, v, 1.2);
    for (const sx of [-1, 1]) { slab(g, M.timber, 0.06, 0.4, 2, u + sx * 0.7, y + 0.95, v, 1.2); add(g, new THREE.CylinderGeometry(0.55, 0.55, 0.08, 14), M.dark, u + sx * 0.8, y + 0.55, v + 0.2).rotation.z = Math.PI / 2; const sh = add(g, new THREE.BoxGeometry(0.07, 0.07, 1.6), M.dark, u + sx * 0.5, y + 0.45, v - 1.7); sh.rotation.x = -0.35; }
    add(g, tiled(0.7, 0.7, 0.7, 0.7), M.timber, u - 0.2, y + 1.14, v + 0.4);
    const sack = add(g, new THREE.SphereGeometry(0.38, 8, 6), M.rope, u + 0.3, y + 0.95, v - 0.4); sack.scale.set(1.2, 0.62, 0.9);
    solid.push([u, v, 1.1]); }
  // benches by the water, under the lamps
  for (const u of [-40, 26, -16]) {
    slab(g, M.timber, 2.2, 0.08, 0.5, u, y + 0.48, 2, 1.2); slab(g, M.timber, 2.2, 0.4, 0.06, u, y + 0.85, 1.75, 1.2);
    for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(0.08, 0.48, 0.45), M.dark, u + sx * 0.95, y + 0.24, 2);
    solid.push([u - 0.6, 2, 0.4], [u + 0.6, 2, 0.4]);
  }
  // two racks of fish split and drying in the wind
  for (const u of [-48, -43.5]) {
    for (const sx of [-1, 1]) { const l = add(g, new THREE.BoxGeometry(0.08, 2.1, 0.08), M.dark, u + sx * 1.6, y + 1, -15); l.rotation.x = 0.0; }
    for (const yy of [1.4, 2]) add(g, new THREE.BoxGeometry(3.4, 0.05, 0.05), M.dark, u, y + yy, -15);
    for (let i = 0; i < 9; i++) for (const yy of [1.4, 2]) { const f = add(g, new THREE.SphereGeometry(0.11, 6, 4), M.fish, u - 1.4 + i * 0.35, y + yy - 0.22, -15); f.scale.set(0.5, 2, 0.3); f.castShadow = false; }
    solid.push([u - 1.6, -15, 0.25], [u + 1.6, -15, 0.25]);
  }
  // fish traps stacked by the water, and coils of rope beside them
  for (const [u, v] of [[-20, -1.5], [55, -2]]) {
    for (let i = 0; i < 6; i++) { const r = i < 3 ? 0 : i < 5 ? 1 : 2, k = i < 3 ? i : i < 5 ? i - 3 : 0; const pot = add(g, new THREE.CylinderGeometry(0.32, 0.38, 0.5, 8, 1, true), M.net, u + (k + r * 0.5) * 0.75, y + 0.25 + r * 0.5, v); pot.castShadow = false; add(g, new THREE.TorusGeometry(0.35, 0.03, 4, 10), M.timber, u + (k + r * 0.5) * 0.75, y + r * 0.5 + 0.02, v).rotation.x = Math.PI / 2; }
    add(g, new THREE.TorusGeometry(0.38, 0.1, 5, 14), M.rope, u - 0.9, y + 0.1, v + 0.3).rotation.x = Math.PI / 2;
    solid.push([u + 0.75, v, 1.3]);
  }
  // barrels stacked three high by the eastern warehouse, and crates waiting at the eastern end
  for (let r = 0; r < 3; r++) for (let k = 0; k < 3 - r; k++) barrel(16.5 + (k + r * 0.5) * 0.72, -34, y + r * 0.9);
  solid.push([17.2, -34, 1.2]);
  for (const [u, v, n] of [[52, -30, 7], [56, -36, 5], [-56, -30, 6]]) {
    for (let i = 0; i < n; i++) { const sz = 0.8 + (i % 3) * 0.15, row = Math.floor(i / 3); const c = add(g, tiled(sz, sz, sz, 0.8), M.timber, u + (i % 3) * 1, y + sz / 2 + (i >= 3 && i < 5 ? 0.95 : 0) * (row ? 1 : 0), v + (i >= 5 ? 1.1 : 0)); c.rotation.y = i * 0.3; }
    solid.push([u + 1, v + 0.4, 1.7]);
  }
  // a pump and a stone trough
  { const u = -27, v = -30;
    slab(g, M.stone, 2.2, 0.6, 0.8, u, y + 0.3, v, 1); add(g, new THREE.BoxGeometry(2, 0.04, 0.6), M.water, u, y + 0.57, v);
    post(g, M.iron, u + 1.5, y, y + 1.4, v, 0.09, 8); const arm = add(g, new THREE.BoxGeometry(0.06, 0.06, 0.8), M.iron, u + 1.5, y + 1.45, v + 0.3); arm.rotation.x = 0.4;
    add(g, new THREE.BoxGeometry(0.4, 0.06, 0.06), M.iron, u + 1.3, y + 1.15, v);
    solid.push([u, v, 1.1], [u + 1.5, v, 0.3]); }
  // the tar kettle on its fire by the slipway, for the seams of the boats
  { const u = 56, v = -14;
    for (let i = 0; i < 3; i++) { const l = add(g, new THREE.BoxGeometry(0.07, 1.3, 0.07), M.iron, u + Math.cos(i * 2.1) * 0.5, y + 0.6, v + Math.sin(i * 2.1) * 0.5); l.rotation.set(Math.sin(i * 2.1) * 0.35, 0, -Math.cos(i * 2.1) * 0.35); }
    add(g, new THREE.CylinderGeometry(0.4, 0.3, 0.45, 12), M.iron, u, y + 0.7, v); add(g, new THREE.CylinderGeometry(0.38, 0.38, 0.02, 12), M.pile, u, y + 0.92, v);
    for (let i = 0; i < 5; i++) add(g, new THREE.CylinderGeometry(0.05, 0.06, 0.6, 5), M.dark, u + Math.cos(i * 1.3) * 0.15, y + 0.1, v + Math.sin(i * 1.3) * 0.15).rotation.set(Math.PI / 2, i * 1.3, 0);
    add(g, new THREE.SphereGeometry(0.18, 6, 4), M.lamp, u, y + 0.08, v).scale.set(1.4, 0.4, 1.4);
    solid.push([u, v, 0.7]); }
  // trees in stone planters along the back of the quay
  for (const u of [-24, -4, 20, 46]) {
    const v = -45.5;
    slab(g, M.stone, 1.6, 0.6, 1.6, u, y + 0.3, v, 1);
    post(g, M.dark, u, y + 0.5, y + 2.6, v, 0.1, 6);
    for (const [dx, dy, dz, r] of [[0, 3.2, 0, 1.1], [0.5, 2.8, 0.3, 0.8], [-0.5, 2.9, -0.2, 0.85], [0.1, 3.7, -0.3, 0.7]]) add(g, new THREE.IcosahedronGeometry(r, 0), M.leaf, u + dx, y + dy, v + dz);
    solid.push([u, v, 1]);
  }
  return solid;
}

// One harbour: its group (already turned so +z is out to sea), what is solid, who stands there
function buildHarbour(h) {
  const M = mats(), roof = M.roofs[h.region] || M.roofs.heart;
  const g = new THREE.Group();
  g.position.set(h.x, 0, h.z);
  g.rotation.y = h.heading;
  g.name = `harbour-${h.id}`;
  const top = QUAY.top, uw = QUAY.u1 - QUAY.u0, vd = QUAY.v1 - QUAY.v0;
  const piles = []; // [u, v, r, top] of every pile and mooring post (solid in the water, see below)
  const props = []; // [u, v, r, height] of the small solid things on the quay and the pier (crates, barrels, bollards, lamps)
  const lamp = (u, y, v) => { lampPost(g, M, u, y, v); props.push([u, v, 0.15, 3.3]); };

  // the quay: a stone wall down into the water with paving on top
  slab(g, M.stone, uw, 6, vd, (QUAY.u0 + QUAY.u1) / 2, top - 3.06, (QUAY.v0 + QUAY.v1) / 2, 2.4);
  slab(g, M.paving, uw, 0.06, vd, (QUAY.u0 + QUAY.u1) / 2, top - 0.03, (QUAY.v0 + QUAY.v1) / 2, 3);
  // bollards along its edge
  for (let u = QUAY.u0 + 4; u <= QUAY.u1 - 4; u += 9.5) {
    if (Math.abs(u) < 4 || Math.abs(u - JETTY.u) < 3 || Math.abs(u - SLIP.u) < 5 || FINGERS.some((f) => Math.abs(u - f.u) < 3)) continue;
    post(g, M.iron, u, top, top + 0.55, QUAY.v1 - 0.8, 0.2, 8); props.push([u, QUAY.v1 - 0.8, 0.28, 0.8]); add(g, new THREE.CylinderGeometry(0.28, 0.24, 0.14, 8), M.iron, u, top + 0.6, QUAY.v1 - 0.8);
  }

  // the long pier and the T at its end, on piles (every other pile stands up as a mooring post)
  const pl = PIER.v1 - QUAY.v1;
  slab(g, M.deck, PIER.w, 0.24, pl, 0, top - 0.12, QUAY.v1 + pl / 2, 1.3);
  slab(g, M.deck, PIER.head, 0.24, PIER.headW, 0, top - 0.12, PIER.v1 + PIER.headW / 2, 1.3);
  for (let v = QUAY.v1 + 4, i = 0; v < PIER.v1; v += 5.5, i++) {
    for (const sd of [1, -1]) { post(g, M.pile, sd * (PIER.w / 2 - 0.1), -9, top + (i % 2 ? 0.9 : -0.1), v, 0.2, 7); piles.push([sd * (PIER.w / 2 - 0.1), v, 0.2, top + (i % 2 ? 0.9 : -0.1)]); }
    add(g, new THREE.BoxGeometry(PIER.w + 0.3, 0.22, 0.22), M.dark, 0, top - 0.36, v);
  }
  for (let u = -PIER.head / 2 + 0.6; u <= PIER.head / 2; u += 4.1) for (const dv of [0.3, PIER.headW - 0.3]) { post(g, M.pile, u, -11, top + (dv > 1 ? 0.9 : -0.1), PIER.v1 + dv, 0.22, 7); piles.push([u, PIER.v1 + dv, 0.22, top + (dv > 1 ? 0.9 : -0.1)]); }
  for (const v of [22, 46, 70]) lamp(-PIER.w / 2 + 0.25, top, v);
  lamp(PIER.head / 2 - 0.6, top, PIER.v1 + PIER.headW / 2);

  // the low jetty for small boats, two steps down from the quay
  const jl = JETTY.v1 - QUAY.v1;
  slab(g, M.deck, JETTY.w, 0.18, jl, JETTY.u, JETTY.top - 0.09, QUAY.v1 + jl / 2, 1.3);
  add(g, new THREE.BoxGeometry(JETTY.w, 0.3, 0.7), M.stone, JETTY.u, top - 0.45, QUAY.v1 + 0.35);
  for (let v = QUAY.v1 + 3; v <= JETTY.v1; v += 4.4) for (const sd of [1, -1]) { post(g, M.pile, JETTY.u + sd * (JETTY.w / 2 - 0.08), -6, JETTY.top + 0.7, v, 0.13, 6); piles.push([JETTY.u + sd * (JETTY.w / 2 - 0.08), v, 0.13, JETTY.top + 0.7]); }

  // the marina: low finger piers on piles, a lamp at the end of each, and its sign on the quay
  for (const f of FINGERS) {
    const fl = f.v1 - QUAY.v1;
    slab(g, M.deck, FINGER.w, 0.2, fl, f.u, FINGER.top - 0.1, QUAY.v1 + fl / 2, 1.3);
    add(g, new THREE.BoxGeometry(FINGER.w, 0.25, 0.7), M.stone, f.u, (top + FINGER.top) / 2 - 0.12, QUAY.v1 + 0.35);
    for (let v = QUAY.v1 + 3; v <= f.v1; v += 5) for (const sd of [1, -1]) { const pu = f.u + sd * (FINGER.w / 2 - 0.08); post(g, M.pile, pu, -8, FINGER.top + 0.6, v, 0.14, 6); piles.push([pu, v, 0.14, FINGER.top + 0.6]); }
    lamp(f.u - FINGER.w / 2 + 0.2, FINGER.top, f.v1 - 0.6);
  }
  for (const sd of [1, -1]) post(g, M.dark, 94 + sd * 3, top, top + 3.6, QUAY.v1 - 1.5, 0.12, 6);
  add(g, new THREE.BoxGeometry(6.4, 0.18, 0.18), M.dark, 94, top + 3.6, QUAY.v1 - 1.5);
  const marina = twoFacedSign('⚓ Marina · berths', 5.2, 0.7); marina.position.set(94, top + 3.1, QUAY.v1 - 1.5); g.add(marina);

  // the slipway: timber ways sloping from the quay down into the water
  const sl = SLIP.v1 - QUAY.v1, sa = Math.atan2(top - SLIP.low, sl), slen = Math.hypot(sl, top - SLIP.low);
  const ramp = slab(g, M.stone, SLIP.w, 0.5, slen, SLIP.u, (top + SLIP.low) / 2 - 0.27, QUAY.v1 + sl / 2, 2.4);
  ramp.rotation.x = sa;
  for (const sd of [1, -1]) { const way = add(g, new THREE.BoxGeometry(0.3, 0.22, slen), M.dark, SLIP.u + sd * 1.5, (top + SLIP.low) / 2 + 0.06, QUAY.v1 + sl / 2); way.rotation.x = sa; }
  // …and above it, on the stocks, the hull the Shipwright is building
  const frame = buildFrame();
  frame.position.set(SLIP.u, top - frame.userData.keel, -9);
  g.add(frame);

  // the Shipwright's yard, and his spars, mast and rudder out on the quay by the slipway
  // (yardSolid: everything solid about the yard and the rest of the quay, [u, v, r, height?])
  const yardSolid = [...shipwrightYard(g, M, roof), ...sparYard(g, M), [38.3, -34, 1], [38.3, -31.5, 1], [38.3, -29, 1]];
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) { const log = add(g, new THREE.CylinderGeometry(0.24, 0.26, 6.5, 8), M.timber, 37.5 + (k + r * 0.5) * 0.54, top + 0.26 + r * 0.46, -31.5); log.rotation.x = Math.PI / 2; }
  const yard = twoFacedSign('⚓ Shipwright', 3, 0.6); yard.position.set(YARD.x, top + YARD.h + 0.75, YARD.z + YARD.d / 2 + 0.2); g.add(yard);
  yardSolid.push(...crane(g, M), ...quayLife(g, M));

  // the Harbour Master's office, with a signboard on a post beside its door
  house(g, M, roof, { x: -14, z: -24.5, w: 8, d: 7, h: 3.2, wall: M.plaster });
  post(g, M.dark, -9.2, top, top + 3, -20.2, 0.08, 6);
  const office = twoFacedSign('Harbour Master', 2.4, 0.5); office.position.set(-10.3, top + 2.7, -20.2); g.add(office);
  // two warehouses behind, and a bench and a notice board outside the Harbour Master's door
  yardSolid.push(...warehouse(g, M, roof, { x: -42, z: -36, w: 12, d: 15, h: 4.6, wall: M.timber }), ...warehouse(g, M, roof, { x: 6, z: -38, w: 10, d: 12, h: 4.2, wall: M.timber }));
  slab(g, M.timber, 2, 0.08, 0.45, -18.3, top + 0.48, -20.4, 1.2);
  for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(0.08, 0.48, 0.4), M.dark, -18.3 + sx * 0.85, top + 0.24, -20.4);
  for (const sx of [-1, 1]) post(g, M.dark, -11.1 + sx * 0.6, top, top + 1.9, -20.7, 0.05, 5);
  slab(g, M.dark, 1.4, 0.9, 0.06, -11.1, top + 1.45, -20.7, 1);
  for (const [dx, dy] of [[-0.35, 0.15], [0.1, 0.2], [0.35, -0.12], [-0.15, -0.2]]) add(g, new THREE.BoxGeometry(0.3, 0.36, 0.01), M.cloth, -11.1 + dx, top + 1.45 + dy, -20.66);

  // the lighthouse on the corner of the quay: white stone with a red band, its lamp always lit
  const L = { u: -55, v: -4 };
  add(g, new THREE.CylinderGeometry(2.1, 3, 15, 16), M.white, L.u, top + 7.5, L.v);
  add(g, new THREE.CylinderGeometry(2.42, 2.6, 2.2, 16), M.band, L.u, top + 9.5, L.v);
  add(g, new THREE.CylinderGeometry(2.9, 2.5, 0.4, 16), M.stone, L.u, top + 15.2, L.v);
  for (let i = 0; i < 10; i++) post(g, M.iron, L.u + Math.cos(i * Math.PI / 5) * 2.75, top + 15.4, top + 16.4, L.v + Math.sin(i * Math.PI / 5) * 2.75, 0.04, 4);
  add(g, new THREE.CylinderGeometry(1.25, 1.25, 2.2, 10), M.lamp, L.u, top + 16.5, L.v);
  add(g, new THREE.ConeGeometry(1.9, 1.6, 10), M.band, L.u, top + 18.4, L.v);
  add(g, new THREE.BoxGeometry(1.1, 2.1, 0.2), M.dark, L.u, top + 1.05, L.v + 2.95);

  // the name of the harbour over the root of the pier
  for (const sd of [1, -1]) post(g, M.dark, sd * 3.2, top, top + 4.2, QUAY.v1 - 1.2, 0.14, 6);
  add(g, new THREE.BoxGeometry(6.8, 0.2, 0.2), M.dark, 0, top + 4.2, QUAY.v1 - 1.2);
  const name = twoFacedSign(`⚓ ${h.name}`, 5.6, 0.8); name.position.set(0, top + 3.65, QUAY.v1 - 1.2); g.add(name);
  lamp(-26, top, 1); lamp(20, top, 1); lamp(-4, top, -30);

  // cargo on the quay: crates, barrels, sacks, coils of rope, and nets hung up to dry
  const cargo = (u, v, n) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + u, r = 0.4 + (i % 3) * 0.75, x = u + Math.cos(a) * r, z = v + Math.sin(a) * r;
      if (i % 3 === 0) { const s = 0.7 + (i % 4) * 0.12; const c = add(g, tiled(s, s, s, 0.7), M.timber, x, top + s / 2, z); c.rotation.y = a; props.push([x, z, s * 0.62, s + 0.3]); }
      else if (i % 3 === 1) { add(g, new THREE.CylinderGeometry(0.34, 0.3, 0.9, 10), M.timber, x, top + 0.45, z); add(g, new THREE.TorusGeometry(0.34, 0.025, 4, 12), M.iron, x, top + 0.62, z).rotation.x = Math.PI / 2; props.push([x, z, 0.36, 1.2]); }
      else { const sack = add(g, new THREE.SphereGeometry(0.38, 8, 6), M.rope, x, top + 0.24, z); sack.scale.set(1.2, 0.62, 0.9); sack.rotation.y = a; props.push([x, z, 0.4, 0.8]); }
    }
  };
  cargo(8, -3, 7); cargo(-7, -6, 5); cargo(16, -14, 6); cargo(-28, -10, 5); cargo(0, PIER.v1 + 3, 4);
  for (const [u, v] of [[5.5, 1], [-22, 2], [34, 2]]) add(g, new THREE.TorusGeometry(0.42, 0.09, 5, 14), M.rope, u, top + 0.09, v).rotation.x = Math.PI / 2;
  for (const u of [-30, -24]) {
    for (const sd of [-1, 1]) { post(g, M.dark, u + sd * 2.4, top, top + 2.3, -5, 0.06, 5); props.push([u + sd * 2.4, -5, 0.12, 2.3]); }
    add(g, new THREE.BoxGeometry(4.9, 0.08, 0.08), M.dark, u, top + 2.3, -5);
    const net = add(g, new THREE.PlaneGeometry(4.6, 1.9, 6, 2), M.net, u, top + 1.32, -5); net.castShadow = false;
  }
  mergeStill(g);

  // boats of the harbour's own folk at their moorings (they ride the swell)
  const moored = [['sailboat', -PIER.w / 2 - 2.3, 34, 0.04], ['rowboat', JETTY.u + JETTY.w / 2 + 1.4, 9, -0.06], ['rowboat', 58, 14, 2.1]].map(([id, u, v, turn]) => {
    const b = buildBoat(id);
    b.position.set(u, 0, v);
    b.userData.turn = turn;
    g.add(b);
    return b;
  });

  // the Shipwright and the Harbour Master
  const folk = [['wright', 'dwarf', { hair: '#6a3a1a' }, { body: { ...ITEMS.linen_shirt, look: { color: '#7a5a3a' } }, legs: { ...ITEMS.wide_trousers, look: { color: '#3a3026' } } }],
    ['master', 'elf', { hair: '#2a2420' }, { body: { ...ITEMS.embroidered_tunic, look: { color: '#1f3f66' } }, legs: { ...ITEMS.wide_trousers, look: { color: '#d8d0bc' } }, head: { ...ITEMS.turban, look: { color: '#f0ece0' } } }]].map(([who, race, look, gear]) => {
    const body = lazyCharacter(() => { const b = buildCharacter({ race, form: 'humanoid', look }); wearGear(b, gear); return b; });
    body.position.set(SPOT[who][0], top, SPOT[who][1]);
    g.add(body);
    return { who, body, ...harbourPoint(h, ...SPOT[who]) };
  });

  // what stops you: walls, posts, the lighthouse (circles, as everywhere else in the world)
  const solid = [];
  const wall = (u, v, r, height = 4) => solid.push({ ...harbourPoint(h, u, v), r, kind: 'wall', height, y: top });
  const walls = (cx, cz, w, d, height) => {
    const n = Math.max(2, Math.round(Math.max(w, d) / 2.2));
    for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { wall(cx - w / 2 + (i / n) * w, cz + s * (d / 2 - 0.9), 1.1, height); wall(cx + s * (w / 2 - 0.9), cz - d / 2 + (i / n) * d, 1.1, height); }
  };
  walls(-14, -24.5, 8, 7, 5); walls(-42, -36, 12, 15, 7); walls(6, -38, 10, 12, 6.5);
  yardSolid.push([-18.3, -20.4, 0.6], [-11.1, -20.7, 0.4]); // the bench and the notice board
  for (const [u, v, r, height] of [...yardSolid, ...props]) wall(u, v, r, height);
  // the Shipwright and the Harbour Master stand their ground: you bump into them, not through them
  for (const who of ['wright', 'master']) wall(SPOT[who][0], SPOT[who][1], 0.38, 2.2);
  wall(L.u, L.v, 3.1, 19); wall(SLIP.u, -9, 2.2, 2.6); wall(SLIP.u, -5.5, 1.8, 2.6); wall(SLIP.u, -12.5, 1.8, 2.6);
  for (const sd of [1, -1]) wall(sd * 3.2, QUAY.v1 - 1.2, 0.2, 4);
  for (const sd of [1, -1]) wall(94 + sd * 3, QUAY.v1 - 1.5, 0.15, 3.6);
  // the piles under the piers stop swimmers and riders in the water; the mooring posts that stand
  // up through the deck stop walkers too (the deck itself and the quay's stone face: see blockAt)
  for (const [u, v, r, ptop] of piles) solid.push({ ...harbourPoint(h, u, v), r, kind: 'wall', y: -12, height: ptop + 12.4 });
  return { h, group: g, solid, folk, moored };
}

// `berthed()`: your boats tied up at their berths now ([{ h: harbour id, id: boat }], the ones not out)
export function createHarbours({ scene, colliders, berthed = () => [] }) {
  const built = new Map(); // harbour id -> { h, group, solid, folk, moored, mine }
  // your own boats at their berths in a harbour's marina (b.mine: boat id -> her model)
  function syncBerths(b) {
    const want = new Set(berthed().filter((q) => q.h === b.h.id).map((q) => q.id));
    for (const [id, root] of b.mine) if (!want.has(id)) { b.group.remove(root); b.mine.delete(id); }
    for (const id of want) {
      if (b.mine.has(id)) continue;
      const root = buildBoat(id), sl = berthSlot(b.h, id);
      root.position.set(sl.u, 0, sl.v);
      root.userData.turn = 0;
      b.group.add(root); b.mine.set(id, root);
    }
  }
  let near = null;         // the built harbour you are at (within a few hundred metres), for the quick checks
  let last = null;

  // the height of the quay, a pier or the slipway under (x, z) at a harbour, or undefined off them
  function deckOf(h, x, z) {
    const { u, v } = harbourPlan(h, x, z);
    if (v > QUAY.v1) {
      if (Math.abs(u) <= PIER.w / 2 && v <= PIER.v1 + PIER.headW) return QUAY.top;
      if (Math.abs(u) <= PIER.head / 2 && v >= PIER.v1 && v <= PIER.v1 + PIER.headW) return QUAY.top;
      if (Math.abs(u - JETTY.u) <= JETTY.w / 2 && v <= JETTY.v1) return v < QUAY.v1 + 0.7 ? QUAY.top - 0.3 : JETTY.top;
      for (const f of FINGERS) if (Math.abs(u - f.u) <= FINGER.w / 2 && v <= f.v1) return v < QUAY.v1 + 0.7 ? (QUAY.top + FINGER.top) / 2 : FINGER.top;
      if (Math.abs(u - SLIP.u) <= SLIP.w / 2 && v <= SLIP.v1) return QUAY.top + (SLIP.low - QUAY.top) * (v - QUAY.v1) / (SLIP.v1 - QUAY.v1);
      return undefined;
    }
    return u >= QUAY.u0 && u <= QUAY.u1 && v >= QUAY.v0 ? QUAY.top : undefined;
  }

  return {
    // build the harbours near (x, z) and take down the far ones (checked as you move)
    update(x, z) {
      if (last && Math.abs(last.x - x) + Math.abs(last.z - z) < 30) return;
      last = { x, z };
      near = null;
      for (const h of HARBOURS) {
        const d = Math.hypot(h.x - x, h.z - z), have = built.get(h.id);
        if (have && d > DROP) {
          scene.remove(have.group); colliders.remove(have.solid);
          have.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
          built.delete(h.id);
        } else if (!have && d < SEE) {
          const b = buildHarbour(h);
          b.mine = new Map();
          syncBerths(b);
          scene.add(b.group); colliders.add(b.solid);
          built.set(h.id, b);
        }
        if (d < HARBOUR_R + 120 && built.has(h.id)) near = built.get(h.id);
      }
    },
    // standing on a quay, pier, jetty or slipway: its height there
    deckAt: (x, z) => (near ? deckOf(near.h, x, z) : undefined),
    // is a body from y0 up to y1 at (x, z) inside the quay's stone or a pier's or the jetty's deck?
    // (the quay is a stone block 6 m deep: from the sea or a lower beach its face is a wall; you
    // walk onto it only where the ground meets it, or up the slipway. Swimmers fit under the decks.)
    blockAt(x, z, y0, y1) {
      if (!near) return false;
      const { u, v } = harbourPlan(near.h, x, z), top = QUAY.top, p = WALL_PAD;
      if (u > QUAY.u0 - p && u < QUAY.u1 + p && v > QUAY.v0 - p && v < QUAY.v1 + p) {
        return y0 < top - STEP && y1 > top - 6;
      }
      const deck = (lo, hi) => y0 < hi - STEP && y1 > lo;
      if (Math.abs(u) < PIER.w / 2 + p && v < PIER.v1 + PIER.headW + p) return deck(top - 0.4, top);
      if (Math.abs(u) < PIER.head / 2 + p && v > PIER.v1 - p && v < PIER.v1 + PIER.headW + p) return deck(top - 0.4, top);
      if (Math.abs(u - JETTY.u) < JETTY.w / 2 + p && v < JETTY.v1 + p) return deck(JETTY.top - 0.2, JETTY.top);
      for (const f of FINGERS) if (Math.abs(u - f.u) < FINGER.w / 2 + p && v < f.v1 + p) return deck(FINGER.top - 0.2, FINGER.top);
      return false;
    },
    // the boats lying at the moorings of the harbour you are at (solid: see hullBlocks in boats.js)
    hulls: () => (near ? [...near.moored, ...near.mine.values()] : []),
    // your boat tied up at her berth here that you stand beside: { harbour, id, x, z, heading }, or null
    berthedAt(x, z) {
      if (!near) return null;
      for (const id of near.mine.keys()) {
        const sl = berthSlot(near.h, id), dx = x - sl.x, dz = z - sl.z, s = Math.sin(sl.heading), c = Math.cos(sl.heading);
        if (Math.abs(dx * c - dz * s) < BOATS[id].beam / 2 + 3 && Math.abs(dx * s + dz * c) < BOATS[id].len / 2 + 3) return { harbour: near.h, id, ...sl };
      }
      return null;
    },
    // your berths changed (rented, bought, ran out) or a boat went out or came back to hers
    refresh() { for (const b of built.values()) syncBerths(b); },
    // a boat's stem within r of a quay, pier or jetty (it can't sail through them)
    pierAt(x, z, r) {
      if (!near) return false;
      const { u, v } = harbourPlan(near.h, x, z);
      if (v < QUAY.v1 + r) return u > QUAY.u0 - r && u < QUAY.u1 + r && v > QUAY.v0;
      if (Math.abs(u) < PIER.w / 2 + r && v < PIER.v1 + PIER.headW + r) return true;
      if (Math.abs(u) < PIER.head / 2 + r && v > PIER.v1 - r && v < PIER.v1 + PIER.headW + r) return true;
      if (FINGERS.some((f) => Math.abs(u - f.u) < FINGER.w / 2 + r && v < f.v1 + r)) return true;
      return Math.abs(u - JETTY.u) < JETTY.w / 2 + r && v < JETTY.v1 + r;
    },
    // the harbour you are at, and whoever you stand beside there ('wright', 'master' or null)
    at(x, z) {
      if (!near) return null;
      const f = near.folk.find((n) => Math.hypot(n.x - x, n.z - z) < TALK);
      return { harbour: near.h, who: f?.who || null };
    },
    tapTargets(list, talk) { if (near) for (const n of near.folk) list.push([n.x, QUAY.top + 1.4, n.z, 3.5, () => talk(near.h, n.who)]); },
    // the moored boats ride the swell, and the two keepers turn to face you
    animate(t, dt, you) {
      if (!near) return;
      for (const b of near.moored) poseBoat(b, t, dt, 0, b.userData.turn, 0);
      for (const b of near.mine.values()) poseBoat(b, t, dt, 0, 0, 0);
      for (const n of near.folk) if (n.body.userData.rig) n.body.rotation.y = Math.atan2(you.x - n.x, you.z - n.z) - near.h.heading;
    },
    dispose() {
      for (const b of built.values()) { scene.remove(b.group); colliders.remove(b.solid); }
      built.clear(); near = null;
    },
  };
}
