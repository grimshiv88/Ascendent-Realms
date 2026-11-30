// The harbours (where they stand and their ground plan: data/boats.mjs). Each is built when you
// come near and taken down when you are far away: a stone quay, a long pier on piles with a T at
// its end, a low jetty for small boats, a marina of finger piers with your own berthed boats, the Shipwright's shed with a hull on the stocks and a
// slipway, the Harbour Master's office, warehouses, a lighthouse, and boats at their moorings.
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
    white: m('#e6e2d6', blocks(8, 4, '#b8b4a8')), band: m('#9a2f26'),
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
// a house with a pitched roof: plaster or timber walls, a door and lit windows on its front (+z)
function house(g, M, roof, { x, z, w, d, h, wall, open = false }) {
  const y = QUAY.top;
  if (open) {
    // an open-fronted shed: posts, a back wall and two ends
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) post(g, M.timber, x + sx * (w / 2 - 0.2), y, y + h, z + sz * (d / 2 - 0.2), 0.2, 6);
    slab(g, wall, w, h, 0.2, x, y + h / 2, z - d / 2 + 0.1, 1.6);
    for (const sx of [-1, 1]) slab(g, wall, 0.2, h, d * 0.6, x + sx * (w / 2 - 0.1), y + h / 2, z - d * 0.2, 1.6);
  } else {
    slab(g, wall, w, h, d, x, y + h / 2, z, 2);
    add(g, new THREE.BoxGeometry(1.1, 2.1, 0.12), M.dark, x, y + 1.05, z + d / 2 + 0.02);
    for (const sx of [-1, 1]) { add(g, new THREE.BoxGeometry(0.9, 0.9, 0.1), M.glass, x + sx * w * 0.3, y + 1.7, z + d / 2 + 0.02); add(g, new THREE.BoxGeometry(1.1, 0.1, 0.16), M.dark, x + sx * w * 0.3, y + 1.2, z + d / 2 + 0.04); }
    for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(0.22, h, 0.22), M.dark, x + sx * (w / 2), y + h / 2, z + d / 2);
  }
  // the roof: two slopes meeting at a ridge along its length, and the gable ends closed
  const rise = w * 0.32, run = Math.hypot(w / 2 + 0.5, rise);
  for (const sx of [-1, 1]) {
    const r = slab(g, roof, run, 0.14, d + 0.9, x + sx * (w / 4 + 0.2), y + h + rise / 2, z, 1.2);
    r.rotation.z = -sx * Math.atan2(rise, w / 2 + 0.5);
  }
  for (const sz of [-1, 1]) {
    const tri = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, rise)]);
    const gable = add(g, new THREE.ShapeGeometry(tri), wall.map ? M.pile : wall, x, y + h, z + sz * (d / 2 - (open ? 0.1 : 0)));
    if (sz < 0) gable.rotation.y = Math.PI;
  }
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

  // the quay: a stone wall down into the water with paving on top
  slab(g, M.stone, uw, 6, vd, (QUAY.u0 + QUAY.u1) / 2, top - 3.06, (QUAY.v0 + QUAY.v1) / 2, 2.4);
  slab(g, M.paving, uw, 0.06, vd, (QUAY.u0 + QUAY.u1) / 2, top - 0.03, (QUAY.v0 + QUAY.v1) / 2, 3);
  // bollards along its edge
  for (let u = QUAY.u0 + 4; u <= QUAY.u1 - 4; u += 9.5) {
    if (Math.abs(u) < 4 || Math.abs(u - JETTY.u) < 3 || Math.abs(u - SLIP.u) < 5 || FINGERS.some((f) => Math.abs(u - f.u) < 3)) continue;
    post(g, M.iron, u, top, top + 0.55, QUAY.v1 - 0.8, 0.2, 8); add(g, new THREE.CylinderGeometry(0.28, 0.24, 0.14, 8), M.iron, u, top + 0.6, QUAY.v1 - 0.8);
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
  for (const v of [22, 46, 70]) lampPost(g, M, -PIER.w / 2 + 0.25, top, v);
  lampPost(g, M, PIER.head / 2 - 0.6, top, PIER.v1 + PIER.headW / 2);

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
    lampPost(g, M, f.u - FINGER.w / 2 + 0.2, FINGER.top, f.v1 - 0.6);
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

  // the Shipwright's open shed, with timber stacked beside it, a bench and a sign
  house(g, M, roof, { x: 28, z: -22, w: 13, d: 9, h: 3.6, wall: M.timber, open: true });
  slab(g, M.timber, 4.2, 0.12, 1.1, 28, top + 0.95, -24, 1.3);
  for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(0.14, 0.9, 0.9), M.dark, 28 + sx * 1.8, top + 0.45, -24);
  for (let r = 0; r < 3; r++) for (let k = 0; k < 4 - r; k++) { const log = add(g, new THREE.CylinderGeometry(0.24, 0.26, 6.5, 8), M.timber, 37.5 + (k + r * 0.5) * 0.54, top + 0.26 + r * 0.46, -30); log.rotation.x = Math.PI / 2; }
  const yard = twoFacedSign('⚓ Shipwright', 3, 0.6); yard.position.set(28, top + 4.1, -17.4); g.add(yard);

  // the Harbour Master's office, with a signboard on a post beside its door
  house(g, M, roof, { x: -14, z: -24.5, w: 8, d: 7, h: 3.2, wall: M.plaster });
  post(g, M.dark, -9.2, top, top + 3, -20.2, 0.08, 6);
  const office = twoFacedSign('Harbour Master', 2.4, 0.5); office.position.set(-10.3, top + 2.7, -20.2); g.add(office);
  // two warehouses behind
  house(g, M, roof, { x: -42, z: -36, w: 12, d: 15, h: 4.6, wall: M.timber });
  house(g, M, roof, { x: 6, z: -38, w: 10, d: 12, h: 4.2, wall: M.timber });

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
  lampPost(g, M, -26, top, 1); lampPost(g, M, 20, top, 1); lampPost(g, M, -4, top, -30);

  // cargo on the quay: crates, barrels, sacks, coils of rope, and nets hung up to dry
  const cargo = (u, v, n) => {
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + u, r = 0.4 + (i % 3) * 0.75, x = u + Math.cos(a) * r, z = v + Math.sin(a) * r;
      if (i % 3 === 0) { const s = 0.7 + (i % 4) * 0.12; const c = add(g, tiled(s, s, s, 0.7), M.timber, x, top + s / 2, z); c.rotation.y = a; }
      else if (i % 3 === 1) { add(g, new THREE.CylinderGeometry(0.34, 0.3, 0.9, 10), M.timber, x, top + 0.45, z); add(g, new THREE.TorusGeometry(0.34, 0.025, 4, 12), M.iron, x, top + 0.62, z).rotation.x = Math.PI / 2; }
      else { const sack = add(g, new THREE.SphereGeometry(0.38, 8, 6), M.rope, x, top + 0.24, z); sack.scale.set(1.2, 0.62, 0.9); sack.rotation.y = a; }
    }
  };
  cargo(8, -3, 7); cargo(-7, -6, 5); cargo(16, -14, 6); cargo(-28, -10, 5); cargo(0, PIER.v1 + 3, 4);
  for (const [u, v] of [[5.5, 1], [-22, 2], [34, 2]]) add(g, new THREE.TorusGeometry(0.42, 0.09, 5, 14), M.rope, u, top + 0.09, v).rotation.x = Math.PI / 2;
  for (const u of [-30, -24]) {
    for (const sd of [-1, 1]) post(g, M.dark, u + sd * 2.4, top, top + 2.3, -5, 0.06, 5);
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
  for (let i = 0; i <= 6; i++) wall(21.5 + i * 2.17, -26.4, 0.5, 4);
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
