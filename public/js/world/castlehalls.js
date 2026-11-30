// The inside of the Emperors' Castle, built from its plan (data/castleplan.mjs) with the room
// builder's own pieces (interiors.js hands them in as `k`): the Castle Ward inside the walls, the
// Entrance Hall with its grand staircase and portraits, a hallway of rooms on each floor of each
// wing, the Inner Court where the royal family trains, the Throne Hall, and up on the third floor
// the Crown Room. Everything still is joined into a few meshes afterwards (see interiors.js).
import * as THREE from 'three';
import { onLayer, flatPlane, flatDisc } from './depthlayer.js';
import { ITEMS } from '../data/items.mjs';
import { CASTLE_ROOMS } from '../data/interiors.mjs';
import * as P from '../data/castleplan.mjs';

// ---------- pictures drawn in code ----------
// a floor of pale and warm marble squares (one tile of the pattern is two squares each way)
function marbleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    g.fillStyle = (i + j) % 2 ? '#b8a488' : '#f1eadb';
    g.fillRect(i * 128, j * 128, 128, 128);
    g.strokeStyle = (i + j) % 2 ? 'rgba(255,255,255,0.16)' : 'rgba(120,100,80,0.18)';
    g.lineWidth = 1.5;
    for (let v = 0; v < 4; v++) { g.beginPath(); g.moveTo(i * 128 + 10 + v * 30, j * 128); g.bezierCurveTo(i * 128 + 60, j * 128 + 40 + v * 9, i * 128 + 20 + v * 14, j * 128 + 90, i * 128 + 70 + v * 12, j * 128 + 128); g.stroke(); }
  }
  g.strokeStyle = 'rgba(70,56,40,0.5)'; g.lineWidth = 2;
  g.strokeRect(0, 0, 128, 128); g.strokeRect(128, 128, 128, 128); g.strokeRect(128, 0, 128, 128); g.strokeRect(0, 128, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
// A painted portrait of one of the realm's great houses: a figure in robes and a crown against a
// dark ground, in the old style. `who`: [skin, hair, robe, ground, ears (0 round, 1 long, 2 beast), beard]
const SITTERS = [
  ['#e8c9a4', '#d8c070', '#7a1a22', '#2a2018', 1, 0], ['#c99a72', '#5a3a22', '#1f3a6a', '#1e2420', 0, 1],
  ['#e2b890', '#8a8a92', '#3a5a34', '#241c18', 2, 0], ['#d8a880', '#2a2020', '#5a2a6a', '#1a1c26', 0, 0],
  ['#efd6b8', '#a8522a', '#8a6a1a', '#221a14', 1, 0], ['#b88a64', '#e8e4dc', '#2a2a32', '#2a1e1a', 0, 1],
];
function portraitTexture(i) {
  const [skin, hair, robe, ground, ears, beard] = SITTERS[i % SITTERS.length];
  const c = document.createElement('canvas');
  c.width = 256; c.height = 344;
  const g = c.getContext('2d');
  const bg = g.createRadialGradient(128, 130, 20, 128, 170, 240);
  bg.addColorStop(0, '#6a5440'); bg.addColorStop(1, ground);
  g.fillStyle = bg; g.fillRect(0, 0, 256, 344);
  // shoulders and robe, a fur collar and a chain of office
  g.fillStyle = robe; g.beginPath(); g.moveTo(18, 344); g.quadraticCurveTo(30, 232, 100, 214); g.lineTo(156, 214); g.quadraticCurveTo(226, 232, 238, 344); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.22)'; g.beginPath(); g.moveTo(128, 222); g.lineTo(150, 344); g.lineTo(106, 344); g.fill();
  g.fillStyle = '#efe6d2'; g.beginPath(); g.moveTo(70, 236); g.quadraticCurveTo(128, 196, 186, 236); g.quadraticCurveTo(128, 262, 70, 236); g.fill();
  g.strokeStyle = '#e0b84a'; g.lineWidth = 5; g.beginPath(); g.moveTo(82, 250); g.quadraticCurveTo(128, 312, 174, 250); g.stroke();
  g.fillStyle = '#e0b84a'; g.beginPath(); g.arc(128, 286, 9, 0, 7); g.fill();
  // neck, head, ears, hair
  g.fillStyle = skin; g.fillRect(112, 180, 32, 44);
  if (ears === 1) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 42, 138); g.lineTo(128 + s * 76, 104); g.lineTo(128 + s * 44, 158); g.fill(); }
  if (ears === 2) { g.fillStyle = hair; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(128 + s * 22, 92); g.lineTo(128 + s * 46, 46); g.lineTo(128 + s * 50, 100); g.fill(); } g.fillStyle = skin; }
  g.beginPath(); g.ellipse(128, 142, 46, 56, 0, 0, 7); g.fill();
  g.fillStyle = hair; g.beginPath(); g.ellipse(128, 112, 50, 40, 0, Math.PI, 0); g.fill();
  g.fillRect(78, 108, 14, 70); g.fillRect(164, 108, 14, 70);
  if (beard) { g.beginPath(); g.moveTo(88, 158); g.quadraticCurveTo(128, 250, 168, 158); g.quadraticCurveTo(128, 190, 88, 158); g.fill(); }
  // a calm face: brows, eyes, the shade of the nose, a mouth
  g.fillStyle = 'rgba(40,24,16,0.85)'; g.fillRect(104, 132, 18, 4); g.fillRect(134, 132, 18, 4);
  g.fillStyle = '#1c1410'; g.beginPath(); g.ellipse(113, 144, 5, 3.4, 0, 0, 7); g.ellipse(143, 144, 5, 3.4, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(90,50,30,0.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(128, 146); g.lineTo(124, 166); g.lineTo(132, 166); g.stroke();
  if (!beard) { g.strokeStyle = 'rgba(120,40,40,0.75)'; g.beginPath(); g.moveTo(116, 178); g.quadraticCurveTo(128, 183, 140, 178); g.stroke(); }
  // the crown
  g.fillStyle = '#e0b84a'; g.beginPath(); g.moveTo(86, 96); g.lineTo(86, 64); g.lineTo(104, 82); g.lineTo(128, 54); g.lineTo(152, 82); g.lineTo(170, 64); g.lineTo(170, 96); g.fill();
  g.fillStyle = '#c0392b'; g.beginPath(); g.arc(128, 82, 6, 0, 7); g.fill();
  // old varnish
  const v = g.createLinearGradient(0, 0, 256, 344); v.addColorStop(0, 'rgba(255,220,150,0.10)'); v.addColorStop(1, 'rgba(20,10,0,0.30)');
  g.fillStyle = v; g.fillRect(0, 0, 256, 344);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function buildCastleHalls(k) {
  const { box, cyl, block, mat, wall, ceiling, chair, table, lamp, swingDoor, plaque, add, person, OX, OZ } = k;
  const { WARD, HALL, COURT, THRONE, STAIR, LANDING, FLIGHTS, ARCH, WING, LAND_Y, UP_Y, TOP_Y, SLAB, TOP_STAIR, TOP_HALL, CROWN, DOOR } = P;
  const ivory = k.plaster, wood = k.wood, darkWood = k.darkWood;
  const white = mat('#ddd5c4', { roughness: 0.55 }), grey = mat('#8f897b'), paving = mat('#a09a8b'), sand = mat('#c2a672', { roughness: 1 });
  const red = mat('#8a1620', { roughness: 1 }), navy = mat('#1f2f5a', { roughness: 1 }), gold = mat('#d2a744', { metalness: 0.8, roughness: 0.32 });
  const iron = mat('#9aa0a8', { metalness: 0.85, roughness: 0.35 }), straw = mat('#c9a85a'), linen = mat('#efe6d0'), parquet = mat('#7a5634', { roughness: 0.6 });
  const glass = mat('#ffe6b0', { emissive: '#ffd890', emissiveIntensity: 1.1 });
  const flame = mat('#ffe0a0', { emissive: '#ffb050', emissiveIntensity: 2 });
  // (the ward is out of doors: its stone and sand glow a little, as in daylight)
  const day = (c, k = 0.42) => mat(c, { emissive: c, emissiveIntensity: k });
  const wardStone = day('#8f897b'), wardPave = day('#a09a8b'), wardSand = day('#c2a672'), wardWhite = day('#cfc7b6', 0.36);
  const marbleTex = marbleTexture();
  const marble = new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.3 }); k.mats.push(marble);
  const sky = new THREE.MeshBasicMaterial({ color: '#a9cdea' }); k.mats.push(sky);
  const paintings = SITTERS.map((_, i) => { const m = new THREE.MeshStandardMaterial({ map: portraitTexture(i), roughness: 0.7 }); k.mats.push(m); return m; });

  // ---------- small pieces ----------
  // a flat floor (tiles `tile` metres across, if it is the marble)
  function flat(x0, x1, z0, z1, y, m) {
    const geo = flatPlane(x1 - x0, z1 - z0);
    if (m === marble) { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (x1 - x0)) / 3, (uv.getY(i) * (z1 - z0)) / 3); }
    const f = new THREE.Mesh(geo, onLayer(m, 1)); // (over the hall's stone floor: depthlayer.js)
    f.position.set((x0 + x1) / 2, y + 0.012, (z0 + z1) / 2);
    add(f);
  }
  // a flat picture on a wall, facing `ry` (0: towards +z, PI: towards -z, +-PI/2: towards +-x)
  function panel(w, h, m, x, y, z, ry, off = 0.07) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
    p.position.set(x + Math.sin(ry) * off, y, z + Math.cos(ry) * off);
    p.rotation.y = ry;
    add(p);
  }
  const framed = (w, h, m, x, y, z, ry) => { box(w + 0.4, h + 0.4, 0.1, gold, x, y - h / 2 - 0.2, z, ry); panel(w, h, m, x, y, z, ry); };
  const portrait = (i, w, x, y, z, ry) => framed(w, w * 1.34, paintings[Math.abs(Math.round(i)) % paintings.length], x, y, z, ry);
  // a window in a wall whose middle is at (x, z)
  const windowAt = (w, h, x, y, z, ry) => { box(w + 0.3, h + 0.3, 0.08, darkWood, x + Math.sin(ry) * 0.16, y - h / 2 - 0.15, z + Math.cos(ry) * 0.16, ry); panel(w, h, glass, x, y, z, ry, 0.22); };
  const banner = (x, y, z, ry, len = 5, m = red) => { box(1.5, len, 0.05, m, x, y, z, ry); box(1.5, 0.22, 0.07, gold, x, y, z, ry); box(1.7, 0.1, 0.1, gold, x, y + len, z, ry); };
  // a hanging ring of candles
  function chandelier(x, y, z, r, power, reach) {
    for (const [rr, dy] of [[r, 0], [r * 0.55, 0.7]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.06, 6, 28), gold);
      ring.rotation.x = Math.PI / 2; ring.position.set(x, y + dy, z); add(ring);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const c = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), flame); c.position.set(x + Math.sin(a) * rr, y + dy + 0.16, z + Math.cos(a) * rr); add(c); }
    }
    box(0.05, 3, 0.05, gold, x, y + 0.7, z);
    lamp(x, y - 0.3, z, power, reach, true);
  }
  // a railing: a hand rail on balusters from (x0, z0) to (x1, z1), rising from y0 to y1, that
  // stops you only at its own height (`base`: what it stands on reaches down to here)
  function railing(x0, z0, x1, z1, y0, y1 = y0, base = null) {
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, L = Math.hypot(len, y1 - y0);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.12, 0.16), gold);
    rail.position.set((x0 + x1) / 2, (y0 + y1) / 2 + 1.05, (z0 + z1) / 2);
    rail.rotation.order = 'YZX'; rail.rotation.y = Math.atan2(-uz, ux); rail.rotation.z = Math.atan2(y1 - y0, len);
    add(rail);
    const n = Math.max(1, Math.round(len / 0.6));
    for (let i = 0; i <= n; i++) {
      const f = i / n, x = x0 + ux * len * f, z = z0 + uz * len * f, y = y0 + (y1 - y0) * f;
      box(0.08, 1.05, 0.08, i % 4 ? white : gold, x, y, z);
      block(x, z, 0.3, base ?? y0, (base == null ? 0 : y - base) + 1.2, { rail: true });
    }
  }
  const pillar = (x, z, y, h, r = 0.55) => { cyl(r, r * 1.12, h, white, x, y, z, 14); box(r * 2.6, 0.3, r * 2.6, gold, x, y + h - 0.3, z); box(r * 2.8, 0.35, r * 2.8, white, x, y, z); block(x, z, r + 0.15, y, h); };
  function armourStand(x, y, z, face = 0, m = iron) {
    cyl(0.28, 0.34, 0.12, darkWood, x, y, z, 10); cyl(0.05, 0.05, 1.3, darkWood, x, y + 0.1, z, 6);
    box(0.62, 0.78, 0.36, m, x, y + 1.1, z, face); box(0.3, 0.32, 0.3, m, x, y + 1.9, z, face); box(0.9, 0.2, 0.3, m, x, y + 1.72, z, face);
    block(x, z, 0.45, y, 2.1);
  }
  function dummy(x, y, z) { cyl(0.08, 0.08, 1.8, wood, x, y, z, 8); cyl(0.3, 0.34, 1, straw, x, y + 0.75, z, 10); box(1.2, 0.1, 0.1, wood, x, y + 1.45, z); block(x, z, 0.4, y, 1.8); }
  function target(x, y, z) { cyl(0.06, 0.06, 1.5, wood, x, y, z, 6); for (const o of [cyl(0.5, 0.5, 0.08, linen, x, y + 1.5, z, 18), cyl(0.22, 0.22, 0.1, red, x, y + 1.5, z, 14)]) o.rotation.z = Math.PI / 2; block(x, z, 0.4, y, 2); }
  function weaponRack(x, y, z, ry) { box(2.6, 1.7, 0.25, darkWood, x, y, z, ry); for (let i = 0; i < 5; i++) box(0.06, 1.5, 0.06, iron, x + Math.cos(ry) * (i - 2) * 0.5 + Math.sin(ry) * 0.18, y + 0.25, z - Math.sin(ry) * (i - 2) * 0.5 + Math.cos(ry) * 0.18); block(x - Math.cos(ry) * 0.7, z + Math.sin(ry) * 0.7, 0.6, y, 1.8); block(x + Math.cos(ry) * 0.7, z - Math.sin(ry) * 0.7, 0.6, y, 1.8); }
  function bookcase(x, y, z, ry) {
    box(2.6, 3.2, 0.5, darkWood, x, y, z, ry);
    const tones = ['#7a2a24', '#2a4a7a', '#3a6a3a', '#8a6a2a', '#5a2a6a'];
    for (let row = 0; row < 4; row++) box(2.3, 0.5, 0.1, mat(tones[(row + Math.round(Math.abs(x + z))) % tones.length]), x + Math.sin(ry) * 0.22, y + 0.3 + row * 0.75, z + Math.cos(ry) * 0.22, ry);
    block(x - Math.cos(ry) * 0.7, z + Math.sin(ry) * 0.7, 0.6, y, 3.2); block(x + Math.cos(ry) * 0.7, z - Math.sin(ry) * 0.7, 0.6, y, 3.2);
  }
  function bed(x, y, z, cover, canopy = false) {
    const w = canopy ? 2.4 : 1.3;
    box(w, 0.5, 2.4, darkWood, x, y, z); box(w - 0.1, 0.16, 1.7, cover, x, y + 0.5, z - 0.3); box(w - 0.4, 0.16, 0.45, linen, x, y + 0.5, z + 0.85); box(w, 1.2, 0.12, darkWood, x, y, z + 1.2);
    if (canopy) { for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.12, 2.9, 0.12, darkWood, x + sx * 1.14, y, z + sz * 1.14); box(2.5, 0.1, 2.5, cover, x, y + 2.9, z); box(2.5, 0.5, 0.04, cover, x, y + 2.4, z - 1.2); }
    block(x, z - 0.5, w / 2, y, 0.9); block(x, z + 0.6, w / 2, y, 0.9);
  }
  function chest(x, y, z, ry = 0) { box(1.1, 0.6, 0.7, wood, x, y, z, ry); box(1.14, 0.2, 0.74, darkWood, x, y + 0.6, z, ry); box(0.16, 0.86, 0.76, gold, x, y, z, ry); block(x, z, 0.6, y, 0.9); }
  function crates(x, y, z) { box(1, 1, 1, wood, x, y, z); box(0.8, 0.8, 0.8, wood, x + 0.1, y + 1, z + 0.05, 0.4); cyl(0.42, 0.42, 1, darkWood, x + 1.2, y, z, 12); block(x, z, 0.75, y, 1.8); block(x + 1.2, z, 0.5, y, 1); }
  // a long table with chairs down both sides (and at the ends): along x if `alongX`
  function longTable(x, y, z, len, alongX, perSide, ends = true) {
    box(alongX ? len : 2, 0.1, alongX ? 2 : len, wood, x, y + 0.75, z);
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(0.16, 0.75, 0.16, darkWood, x + (alongX ? a * (len / 2 - 0.3) : b * 0.8), y, z + (alongX ? b * 0.8 : a * (len / 2 - 0.3)));
    for (let s = -len / 2 + 0.8; s <= len / 2 - 0.7; s += 1.5) block(x + (alongX ? s : 0), z + (alongX ? 0 : s), 1.05, y, 1);
    for (let i = 0; i < perSide; i++) {
      const s = -len / 2 + 1 + (i * (len - 2)) / Math.max(1, perSide - 1);
      if (alongX) { chair(x + s, z - 1.5, y, 0); chair(x + s, z + 1.5, y, Math.PI); } else { chair(x - 1.5, z + s, y, Math.PI / 2); chair(x + 1.5, z + s, y, -Math.PI / 2); }
    }
    if (ends) { if (alongX) { chair(x - len / 2 - 0.6, z, y, Math.PI / 2); chair(x + len / 2 + 0.6, z, y, -Math.PI / 2); } else { chair(x, z - len / 2 - 0.6, y, 0); chair(x, z + len / 2 + 0.6, y, Math.PI); } }
  }
  function hearth(x, y, z, ry) {
    box(2.6, 2, 0.8, grey, x, y, z, ry); box(3, 0.2, 1, white, x, y + 2, z, ry);
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.8, 8), flame); f.position.set(x + Math.sin(ry) * 0.3, y + 0.55, z + Math.cos(ry) * 0.3); add(f);
    lamp(x + Math.sin(ry) * 1.2, y + 1, z + Math.cos(ry) * 1.2, 12, 10, true);
    block(x - Math.cos(ry) * 0.8, z + Math.sin(ry) * 0.8, 0.7, y, 2); block(x + Math.cos(ry) * 0.8, z - Math.sin(ry) * 0.8, 0.7, y, 2);
  }
  const rug = (x, y, z, w, d, m = red) => { box(w + 0.3, 0.02, d + 0.3, onLayer(gold, 2), x, y, z); box(w, 0.035, d, onLayer(m, 3), x, y, z); }; // (over the floor, layer 1)
  // the castle's people (built when you can see where they stand)
  const GUARD = { weapon: ITEMS.iron_spear, head: ITEMS.knight_helm, body: ITEMS.knight_plate };
  const KNIGHT = { weapon: ITEMS.knight_blade, body: ITEMS.knight_plate };
  const guard = (x, y, z, face, area, title = 'Royal Guard') => person({ race: ['elf', 'dwarf', 'beastkin'][Math.abs(Math.round(x + z)) % 3], gear: GUARD, x, y, z, face, area, title });
  const maid = (x, y, z, face, area) => person({ race: ['elf', 'hobbit'][Math.abs(Math.round(x)) % 2], look: { accent: '#f0ead8', cloth: '#22222a' }, x, y, z, face, area, title: 'Maid' });
  // two who train together: they step in and back and swing in turn
  const spar = (phase) => (body, t) => {
    const rig = body.userData.rig, s = Math.sin(t * 2.2 + phase);
    body.position.x = body.userData.at.x + Math.sin(body.rotation.y) * s * 0.22;
    body.position.z = body.userData.at.z + Math.cos(body.rotation.y) * s * 0.22;
    if (rig.arms?.[0]) rig.arms[0].shoulder.rotation.x = -1.1 - Math.max(0, s) * 0.9;
  };

  // ================= the Castle Ward =================
  {
    const W = WARD;
    flat(W.x0, W.x1, W.z0, W.z1, 0, wardPave);
    box(9, 0.05, W.z1 - W.z0, wardWhite, 0, 0, (W.z0 + W.z1) / 2);
    for (const s of [-1, 1]) box(0.5, 0.07, W.z1 - W.z0, wardStone, s * 4.5, 0, (W.z0 + W.z1) / 2);
    rug(0, 0.05, (W.z0 + W.z1) / 2, 3.4, W.z1 - W.z0 - 0.6);
    // the walls round it, with their battlements and corner towers, and the sky over it
    wall(W.x0, W.z0, W.x1, W.z0, 0, 10, [[-W.x0 - 1.2, -W.x0 + 1.2, 0, 2.75]], wardStone);
    for (const s of [-1, 1]) {
      wall(s * W.x1, W.z0, s * W.x1, W.z1, 0, 10, [], wardStone);
      for (let z = W.z0 + 1; z < W.z1; z += 2.4) box(0.5, 1, 1.2, wardStone, s * W.x1, 10, z);
      cyl(3, 3.3, 14, wardStone, s * W.x1, 0, W.z0, 16); block(s * W.x1, W.z0, 3.3, 0, 14);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(3.6, 5, 16), red); cone.position.set(s * W.x1, 16.5, W.z0); add(cone);
    }
    for (let x = W.x0 + 1; x < W.x1; x += 2.4) if (Math.abs(x) > 3) box(1.2, 1, 0.5, wardStone, x, 10, W.z0);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(84, 52), sky); top.rotation.x = Math.PI / 2; top.position.set(0, W.h, -26); add(top);
    for (const [x, z, ry, w] of [[0, W.z0 - 6, 0, 84], [W.x0 - 6, -26, Math.PI / 2, 50], [W.x1 + 6, -26, -Math.PI / 2, 50], [W.x0 - 6, -0.1, Math.PI, 12], [W.x1 + 6, -0.1, Math.PI, 12]]) panel(w, W.h, sky, x, W.h / 2, z, ry, 0);
    // the keep's face: pilasters and a gold band across it
    for (const x of [-27, -17.5, -10.5, 10.5, 17.5, 27]) box(1.1, W.h, 0.5, wardWhite, x, 0, -0.2);
    box(W.x1 - W.x0, 0.5, 0.6, gold, 0, 18.5, -0.2); box(W.x1 - W.x0, 0.8, 0.7, wardWhite, 0, 19, -0.2);
    // the front of the keep: the great door standing open, a round window over it, banners
    wall(W.x0, 0, W.x1, 0, 0, W.h, [[-W.x0 - DOOR.half, -W.x0 + DOOR.half, 0, DOOR.h]], wardWhite);
    for (const s of [-1, 1]) {
      box(0.5, DOOR.h + 0.5, 0.7, gold, s * (DOOR.half + 0.25), 0, 0);
      box(DOOR.half - 0.1, DOOR.h - 0.1, 0.16, darkWood, s * (DOOR.half + 0.1), 0, -DOOR.half / 2 - 0.3, s * 1.45);
      box(DOOR.half - 0.1, 0.14, 0.2, gold, s * (DOOR.half + 0.1), DOOR.h * 0.3, -DOOR.half / 2 - 0.3, s * 1.45);
      box(DOOR.half - 0.1, 0.14, 0.2, gold, s * (DOOR.half + 0.1), DOOR.h * 0.72, -DOOR.half / 2 - 0.3, s * 1.45);
      block(s * (DOOR.half + 0.4), -1.2, 0.7, 0, DOOR.h);
      banner(s * 7, 8, -0.25, Math.PI, 8); banner(s * 14, 8, -0.25, Math.PI, 8);
      windowAt(2, 5, s * 21, 13, 0, Math.PI);
    }
    box(DOOR.half * 2 + 1.5, 0.6, 0.8, gold, 0, DOOR.h, 0);
    for (const ry of [0, Math.PI]) { const rose = new THREE.Mesh(new THREE.CircleGeometry(2.6, 28), glass); rose.position.set(0, 13, ry ? -0.2 : 0.2); rose.rotation.y = ry; add(rose); const rim = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.16, 6, 28), gold); rim.position.copy(rose.position); add(rim); }
    // braziers along the walk
    for (const z of [-36, -22, -8]) for (const s of [-1, 1]) { cyl(0.3, 0.2, 1.1, iron, s * 5.6, 0, z, 10); block(s * 5.6, z, 0.35, 0, 1.2); if (s > 0 || z === -22) lamp(s * 5.6, 1.4, z, 22, 20); else { const f = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), flame); f.position.set(s * 5.6, 1.4, z); add(f); } }
    // a training ground each side of the walk: sand, a fence, dummies, targets and racks
    for (const s of [-1, 1]) {
      flat(s > 0 ? 8 : -27, s > 0 ? 27 : -8, -38, -8, 0.01, wardSand);
      for (let z = -38; z <= -8; z += 3) if (z !== -23) { box(0.14, 1, 0.14, wood, s * 8, 0, z); block(s * 8, z, 0.2, 0, 1); } // (no post in the gateway)
      for (const y of [0.45, 0.9]) { box(0.08, 0.08, 12, wood, s * 8, y, -32); box(0.08, 0.08, 12, wood, s * 8, y, -14); } // (a gap in the fence at the middle)
      for (let z = -37.6; z < -26.2; z += 0.9) block(s * 8, z, 0.3, 0, 1); for (let z = -19.6; z < -8.4; z += 0.9) block(s * 8, z, 0.3, 0, 1);
      for (const z of [-34, -30, -26]) dummy(s * 14, 0, z);
      for (const z of [-16, -12]) target(s * 28.6, 0, z);
      weaponRack(s * 20, 0, -39.4, 0);
      box(4, 0.45, 0.6, wood, s * 24, 0, -24); block(s * 24, -24, 0.6, 0, 0.6);
    }
    // the garrison at drill: a sergeant with a soldier at the dummies on the left, two sparring on the right
    person({ race: 'dwarf', gear: KNIGHT, x: -17, z: -30, face: Math.PI / 2, area: 'ward', title: 'Sergeant' });
    person({ race: 'elf', gear: GUARD, x: -12.8, z: -30, face: -Math.PI / 2, area: 'ward', title: 'Soldier', act: spar(0) });
    person({ race: 'beastkin', gear: KNIGHT, x: 16, z: -22, face: Math.PI / 2, area: 'ward', title: 'Soldier', act: spar(0) });
    person({ race: 'elf', gear: KNIGHT, x: 18, z: -22, face: -Math.PI / 2, area: 'ward', title: 'Soldier', act: spar(Math.PI) });
  }

  // ================= the Entrance Hall =================
  {
    const H = HALL;
    flat(H.x0, H.x1, H.z0, H.z1, 0, marble);
    ceiling(H.x0, H.x1, H.z0, H.z1, H.h);
    // side walls, with an arch into the wing on each floor
    for (const s of [-1, 1]) {
      const x = s * H.x1;
      wall(x, 0, x, H.z1, 0, H.h, [[ARCH.z0, ARCH.z1, 0, H.h]]);
      box(0.32, UP_Y - ARCH.h, ARCH.z1 - ARCH.z0 + 0.06, ivory, x, ARCH.h, (ARCH.z0 + ARCH.z1) / 2);
      box(0.32, H.h - UP_Y - ARCH.h, ARCH.z1 - ARCH.z0 + 0.06, ivory, x, UP_Y + ARCH.h, (ARCH.z0 + ARCH.z1) / 2);
      for (let z = ARCH.z0 + 0.4; z < ARCH.z1; z += 0.8) { block(x, z, 0.45, ARCH.h, UP_Y - ARCH.h - 0.5); block(x, z, 0.45, UP_Y + ARCH.h, 6); }
      for (const y of [0, UP_Y]) for (const z of [ARCH.z0, ARCH.z1]) box(0.5, ARCH.h, 0.3, gold, x, y, z);
      for (const y of [ARCH.h, UP_Y + ARCH.h]) box(0.5, 0.3, ARCH.z1 - ARCH.z0 + 0.6, gold, x, y, (ARCH.z0 + ARCH.z1) / 2);
      plaque(s > 0 ? 'East Wing' : 'West Wing', x - s * 0.18, ARCH.h + 0.9, 17, -s * Math.PI / 2, 3);
      plaque(s > 0 ? 'East Wing' : 'West Wing', x - s * 0.18, UP_Y + ARCH.h + 0.9, 17, -s * Math.PI / 2, 3);
      // tall windows high in the wall, portraits under them along the gallery, banners
      for (const z of [5, 10.5, 23.5, 29]) windowAt(1.8, 4.6, x, 16.4, z, -s * Math.PI / 2);
      portrait(s > 0 ? 1 : 2, 2.2, x - s * 0.2, 11.4, 8, -s * Math.PI / 2); portrait(s > 0 ? 3 : 4, 2.2, x - s * 0.2, 11.4, 27, -s * Math.PI / 2);
      banner(x - s * 0.2, 2.6, 6, -s * Math.PI / 2, 4.6); banner(x - s * 0.2, 2.6, 27, -s * Math.PI / 2, 4.6);
    }
    // the back wall: a doorway to the Inner Court each side of the stairs, under the landing
    wall(H.x0, H.z1, H.x1, H.z1, 0, H.h, P.COURT_DOORS.map((d) => [d.x0 - H.x0, d.x1 - H.x0, 0, P.COURT_DOOR_H]));
    for (const d of P.COURT_DOORS) for (const x of [d.x0, d.x1]) box(0.3, P.COURT_DOOR_H, 0.5, gold, x, 0, H.z1);
    // the red carpet from the great door to the stairs
    rug(0, 0.01, (0.6 + STAIR.z0) / 2, 5, STAIR.z0 - 0.6);
    // ---- the grand staircase: one wide flight up to the landing ----
    const sd = (STAIR.z1 - STAIR.z0) / STAIR.steps, sw = STAIR.x1 - STAIR.x0;
    for (let i = 0; i < STAIR.steps; i++) {
      const z = STAIR.z0 + (i + 0.5) * sd, top = ((i + 1) / STAIR.steps) * LAND_Y;
      box(sw, top, sd, white, 0, 0, z);
      box(5, 0.03, sd, red, 0, top, z); box(5, LAND_Y / STAIR.steps, 0.03, red, 0, top - LAND_Y / STAIR.steps, z - sd / 2);
      for (const s of [-1, 1]) box(0.14, 0.04, sd, gold, s * 2.5, top, z);
    }
    for (const s of [-1, 1]) {
      railing(s * 4.4, STAIR.z0 + sd / 2, s * 4.4, STAIR.z1 - sd / 2, LAND_Y / STAIR.steps, LAND_Y, 0);
      cyl(0.26, 0.3, 1.6, white, s * 4.4, 0, STAIR.z0 - 0.2, 12); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.3, 12, 10), gold); knob.position.set(s * 4.4, 1.85, STAIR.z0 - 0.2); add(knob);
      block(s * 4.4, STAIR.z0 - 0.2, 0.4, 0, 2);
      armourStand(s * 7, 0, STAIR.z0 - 1, 0, gold);
    }
    // ---- the landing under the portraits, and a flight each side up to the gallery ----
    box(LANDING.x1 - LANDING.x0, SLAB, LANDING.z1 - LANDING.z0, white, 0, LAND_Y - SLAB, (LANDING.z0 + LANDING.z1) / 2);
    box(LANDING.x1 - LANDING.x0 - 0.6, 0.03, 3, red, 0, LAND_Y, (LANDING.z0 + LANDING.z1) / 2);
    for (const s of [-1, 1]) {
      wall(s * STAIR.x1, LANDING.z0, s * STAIR.x1, LANDING.z1, 0, LAND_Y - SLAB); // (shut in under the middle of the landing)
      railing(s * (STAIR.x1 + 0.3), LANDING.z0 + 0.15, s * (LANDING.x1 - 0.2), LANDING.z0 + 0.15, LAND_Y);
    }
    for (const F of FLIGHTS) {
      const s = F.side, fd = (F.x1 - F.x0) / F.steps;
      for (let i = 0; i < F.steps; i++) {
        const x = s * (10 + (i + 0.5) * fd), top = LAND_Y + ((i + 1) / F.steps) * (UP_Y - LAND_Y);
        box(fd, top, F.z1 - F.z0, white, x, 0, 32);
        box(fd, 0.03, 3, red, x, top, 32); box(0.03, (UP_Y - LAND_Y) / F.steps, 3, red, x - s * fd / 2, top - (UP_Y - LAND_Y) / F.steps, 32);
      }
      railing(s * (10 + fd / 2), F.z0 + 0.15, s * (18 - fd / 2), F.z0 + 0.15, LAND_Y + (UP_Y - LAND_Y) / F.steps, UP_Y, 0);
      for (let z = F.z0 + 0.4; z < F.z1; z += 0.7) block(s * 10.2, z, 0.3, 0, LAND_Y - SLAB); // (the flight's side, beside the way to the court)
    }
    // the portraits in the middle, over the landing
    portrait(0, 4.4, 0, 9.9, H.z1 - 0.2, Math.PI);
    portrait(5, 2.6, -6.4, 8.9, H.z1 - 0.2, Math.PI); portrait(3, 2.6, 6.4, 8.9, H.z1 - 0.2, Math.PI);
    for (const s of [-1, 1]) banner(s * 13.5, 10.2, H.z1 - 0.2, Math.PI, 6);
    lamp(0, 12.5, 29, 34, 22, true);
    // ---- the gallery round the hall ----
    for (const s of [-1, 1]) {
      box(6, SLAB, H.z1, white, s * 21, UP_Y - SLAB, H.z1 / 2);
      box(2.4, 0.03, H.z1 - 1, red, s * 21, UP_Y, H.z1 / 2);
      box(0.2, 0.3, 25, gold, s * 18.05, UP_Y - SLAB - 0.05, 17.5);
      railing(s * 18.15, 5.3, s * 18.15, LANDING.z0 - 0.3, UP_Y);
      for (const z of [5.6, 11.6, 23, 29.4]) pillar(s * 18.7, z, 0, UP_Y - SLAB);
      lamp(s * 21, 6.4, 9, 16, 16); lamp(s * 21, 6.4, 26, 16, 16);
    }
    box(36, SLAB, 5, white, 0, UP_Y - SLAB, 2.5); box(35, 0.03, 2.4, red, 0, UP_Y, 2.5); box(36, 0.3, 0.2, gold, 0, UP_Y - SLAB - 0.05, 4.95);
    railing(-17.8, 5.15, 17.8, 5.15, UP_Y);
    chandelier(0, 14.5, 10.5, 2.6, 70, 46); chandelier(0, 15.5, 24, 2, 46, 40);
    // the Head Butler at his desk by the door, and a maid at her work
    box(3.4, 1.05, 0.9, darkWood, 13, 0, 8); box(3.6, 0.08, 1.05, gold, 13, 1.05, 8);
    for (const dx of [-1.1, 0, 1.1]) block(13 + dx, 8, 0.6, 0, 1.2);
    person({ race: 'elf', look: { accent: '#1c1c24', cloth: '#1c1c24' }, x: 13, z: 9.2, face: Math.PI, area: 'hall', title: 'Head Butler' });
    k.setCounter(13, 7.1);
    maid(-9, 0, 13, Math.PI / 2, 'hall');
  }

  // ================= the Inner Court: the royal training ring =================
  {
    const C = COURT, mid = (C.z0 + C.z1) / 2;
    flat(C.x0, C.x1, C.z0, C.z1, 0, paving);
    ceiling(C.x0, C.x1, C.z0, C.z1, C.h);
    for (const s of [-1, 1]) {
      wall(s * C.x1, C.z0, s * C.x1, C.z1, 0, C.h);
      for (const z of [40, 47, 54]) windowAt(1.8, 6, s * C.x1, 9, z, -s * Math.PI / 2);
      pillar(s * 12.5, C.z0 + 3, 0, C.h, 0.6); pillar(s * 12.5, C.z1 - 3, 0, C.h, 0.6);
      weaponRack(s * 15.4, 0, mid, -s * Math.PI / 2);
      box(0.6, 0.45, 3, white, s * 15.2, 0, mid - 6); block(s * 15.2, mid - 6.8, 0.45, 0, 0.6); block(s * 15.2, mid - 5.2, 0.45, 0, 0.6);
      for (const dz of [-0.7, 0.7]) k.seats.push({ x: OX + s * 15.2, z: OZ + mid - 6 + dz, y: 0, heading: -s * Math.PI / 2 });
    }
    const ring = new THREE.Mesh(flatDisc(6, 40), onLayer(sand, 2)); ring.position.set(0, 0.03, mid); add(ring);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(6, 0.1, 6, 40), white); rim.rotation.x = Math.PI / 2; rim.position.set(0, 0.06, mid); add(rim);
    plaque('Royal Training Ring', 0, 5.2, C.z0 + 0.2, 0, 4.6);
    chandelier(0, 11.5, mid, 2.4, 90, 50);
    lamp(-11, 5, C.z0 + 4, 26, 22); lamp(11, 5, C.z1 - 4, 26, 22);
    // the Prince spars with the Knight-Captain; the Princess works at a dummy
    person({ race: 'elf', look: { accent: '#7a1a22', cloth: '#7a1a22' }, gear: { weapon: ITEMS.knight_blade }, x: 1.05, z: mid, face: -Math.PI / 2, area: 'court', title: 'Prince', act: spar(0) });
    person({ race: 'beastkin', gear: KNIGHT, x: -1.05, z: mid, face: Math.PI / 2, area: 'court', title: 'Knight-Captain', act: spar(Math.PI) });
    dummy(8.6, 0, mid + 6);
    person({ race: 'elf', look: { accent: '#1f3a6a', cloth: '#1f3a6a' }, gear: { weapon: ITEMS.knight_blade }, x: 7.3, z: mid + 6, face: Math.PI / 2, area: 'court', title: 'Princess', act: spar(1.3) });
    // the way on to the Throne Hall
    wall(C.x0, C.z1, C.x1, C.z1, 0, C.h, [[P.THRONE_DOOR.x0 - C.x0, P.THRONE_DOOR.x1 - C.x0, 0, P.THRONE_DOOR.h]]);
    for (const x of [P.THRONE_DOOR.x0, P.THRONE_DOOR.x1]) box(0.4, P.THRONE_DOOR.h, 0.5, gold, x, 0, C.z1);
    box(6.8, 0.4, 0.5, gold, 0, P.THRONE_DOOR.h, C.z1);
    plaque('Throne Hall', 0, P.THRONE_DOOR.h + 1, C.z1 - 0.2, Math.PI, 3.4);
  }

  // ================= the Throne Hall =================
  {
    const T = THRONE;
    flat(T.x0, T.x1, T.z0, T.z1, 0, marble);
    ceiling(T.x0, T.x1, T.z0, T.z1, T.h);
    wall(T.x0, T.z1, T.x1, T.z1, 0, T.h);
    rug(0, 0.01, (T.z0 + 0.6 + 77) / 2, 3.6, 77 - T.z0 - 0.6);
    for (const s of [-1, 1]) {
      wall(s * T.x1, T.z0, s * T.x1, T.z1, 0, T.h);
      for (const z of [65, 72, 79]) { pillar(s * 11, z, 0, T.h, 0.65); banner(s * (T.x1 - 0.2), 5, z + 3.4, -s * Math.PI / 2, 6); windowAt(1.8, 5, s * T.x1, 12.5, z, -s * Math.PI / 2); }
      guard(s * 3.4, 0, 76.4, Math.PI, 'throne', 'Throne Guard');
    }
    // the dais and the empty throne
    box(11, 0.3, 7, white, 0, 0, 82.2); box(8.6, 0.3, 5.4, white, 0, 0.3, 82.8); box(6.4, 0.3, 4, red, 0, 0.6, 83.4);
    box(1.8, 0.7, 1.5, gold, 0, 0.9, 83.8); box(1.8, 4.2, 0.3, gold, 0, 0.9, 84.6); box(1.2, 3, 0.12, red, 0, 1.7, 84.42);
    for (const s of [-1, 1]) { box(0.3, 1.5, 1.5, gold, s * 1.05, 0.9, 83.8); cyl(0.14, 0.14, 5.4, gold, s * 1.1, 0.9, 84.6, 8); }
    for (let x = -5; x <= 5; x += 1.25) for (const z of [79.2, 80.6, 82, 83.4, 84.8]) block(x, z, 0.8, 0, 2.2);
    portrait(0, 3, 0, 11.6, T.z1 - 0.2, Math.PI);
    chandelier(0, 11.5, 67, 2.2, 56, 40); chandelier(0, 11.5, 78, 2.2, 56, 40);
  }

  // ================= the wings: a hallway of rooms on each floor =================
  const furnish = {
    council(r, y, cx, cz) {
      longTable(cx, y, cz, 13, true, 7); rug(cx, y + 0.005, cz, 16, 6.4);
      banner(cx - 6, y + 1.6, r.z1 - 0.2, Math.PI, 3); banner(cx + 6, y + 1.6, r.z1 - 0.2, Math.PI, 3); portrait(0, 1.8, cx, y + 3.7, r.z1 - 0.2, Math.PI);
      lamp(cx - 8, y + 4.2, cz, 26, 20); lamp(cx + 8, y + 4.2, cz, 26, 20);
    },
    scribes(r, y, cx, cz) { for (const dx of [-3, 3]) { box(2, 0.8, 1, darkWood, cx + dx, y, cz + 1); block(cx + dx, cz + 1, 0.9, y, 1); chair(cx + dx, cz + 2.1, y, Math.PI); box(0.5, 0.04, 0.7, linen, cx + dx, y + 0.8, cz + 1); } bookcase(cx - 3, y, r.z1 - 0.45, Math.PI); bookcase(cx + 3, y, r.z1 - 0.45, Math.PI); },
    kitchen(r, y, cx, cz) {
      box(5, 0.9, 1.4, wood, cx, y, cz); block(cx - 1.4, cz, 1, y, 1); block(cx + 1.4, cz, 1, y, 1);
      hearth(cx - 3, y, r.z0 + 0.5, 0); const pot = cyl(0.6, 0.5, 0.7, iron, cx + 3.4, y, r.z0 + 1.2); pot.castShadow = true; block(cx + 3.4, r.z0 + 1.2, 0.7, y, 1);
      for (const dx of [-5.2, 4.9]) crates(cx + dx, y, cz + 3);
      maid(cx + 1.4, y, cz - 1.5, 0, 'east0');
    },
    dining(r, y, cx, cz) { longTable(cx, y, cz, 8.6, true, 5); for (const dx of [-2.5, 0, 2.5]) { cyl(0.05, 0.1, 0.4, gold, cx + dx, y + 0.85, cz, 8); const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), flame); f.position.set(cx + dx, y + 1.32, cz); add(f); } maid(cx - 5.4, y, cz - 3.6, Math.PI / 4, 'east0'); },
    servants(r, y, cx, cz) { table(cx - 2.5, cz, y, 0.9, 4); for (const dx of [2.2, 4.4]) bed(cx + dx, y, r.z0 + 2.1, navy); hearth(cx - 3, y, r.z0 + 0.5, 0); },
    training(r, y) {
      const R = P.TRAIN_RING;
      const ring = new THREE.Mesh(flatDisc(R.r, 36), onLayer(sand, 2)); ring.position.set(R.x, y + 0.03, R.z); add(ring);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R.r, 0.09, 6, 36), red); rim.rotation.x = Math.PI / 2; rim.position.set(R.x, y + 0.06, R.z); add(rim);
      for (const dx of [-10.5, -8.6]) dummy(r.x0 + 13.33 + dx + 0.6, y, r.z1 - 1.4);
      weaponRack(r.x0 + 4, y, r.z1 - 0.4, Math.PI); weaponRack(r.x0 + 0.4, y, (r.z0 + r.z1) / 2, Math.PI / 2);
      person({ race: 'dwarf', gear: KNIGHT, x: R.master.x, y, z: R.master.z, face: -Math.PI / 2, area: 'west0', title: 'Training Master' });
      k.spots.push({ x: OX + R.master.x - 1.2, z: OZ + R.master.z, y, event: 'castle-train', r: 2.4 });
      lamp(R.x, y + 4.2, R.z, 18, 16);
    },
    armoury(r, y, cx, cz) { for (const dx of [-4, -1.3, 1.3, 4]) armourStand(cx + dx, y, r.z1 - 1, Math.PI, dx % 2 ? iron : gold); weaponRack(cx - 3, y, cz - 1, 0); weaponRack(cx + 3, y, cz - 1, 0); },
    guardroom(r, y, cx, cz) { table(cx, cz, y, 1, 5); for (const dx of [-4.6, 4.6]) bed(cx + dx, y, r.z0 + 2.1, red); weaponRack(cx, y, r.z0 + 0.4, 0); guard(cx + 2.6, y, cz + 2.6, Math.PI, 'west0'); },
    infirmary(r, y, cx) { for (const dx of [-4.5, -1.5, 1.5, 4.5]) bed(cx + dx, y, r.z0 + 2.1, linen); box(1.6, 1.8, 0.5, darkWood, cx + 5, y, r.z1 - 2.5, Math.PI / 2); },
    stores(r, y, cx, cz) { for (const [dx, dz] of [[-4.6, -3.6], [-4.6, 0.6], [2.6, -3.8], [3, 0.4], [-1, -4]]) crates(cx + dx, y, cz + dz); },
    chamber(r, y, cx, cz) { table(cx, cz, y, 1.1, 8); rug(cx, y + 0.005, cz, 6, 6, navy); portrait(Math.round(cx), 1.4, cx, y + 3.2, r.z1 - 0.2, Math.PI); },
    library(r, y, cx, cz) { for (const dx of [-4.6, -1.6, 1.6, 4.6]) bookcase(cx + dx, y, r.z0 + 0.45, 0); table(cx, cz + 1, y, 1, 4); rug(cx, y + 0.005, cz + 1, 5, 5, navy); },
    maps(r, y, cx, cz) {
      box(4.6, 0.9, 2.8, darkWood, cx, y, cz); box(4.2, 0.04, 2.4, mat('#d8c79a'), cx, y + 0.9, cz); box(1.6, 0.05, 1, mat('#6a8a5a'), cx - 0.6, y + 0.93, cz + 0.2); box(0.9, 0.05, 0.7, mat('#5a7a9a'), cx + 1.2, y + 0.93, cz - 0.4);
      for (const dx of [-1.6, 0, 1.6]) block(cx + dx, cz, 1.3, y, 1);
      cyl(0.08, 0.3, 1, darkWood, cx + 4.6, y, cz - 3, 8); const globe = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), mat('#3a6a8a')); globe.position.set(cx + 4.6, y + 1.4, cz - 3); add(globe); block(cx + 4.6, cz - 3, 0.5, y, 1.8);
    },
    parlour(r, y, cx, cz) { hearth(cx, y, r.z0 + 0.5, 0); rug(cx, y + 0.005, cz, 6, 5); cyl(0.8, 0.8, 0.45, darkWood, cx, y, cz, 16); block(cx, cz, 0.8, y, 0.6); for (const [dx, dz, f] of [[-2, 0, Math.PI / 2], [2, 0, -Math.PI / 2], [0, 2, Math.PI]]) chair(cx + dx, cz + dz, y, f); },
    bedchamber(r, y, cx, cz) { bed(cx, y, r.z1 - 1.9, red, true); rug(cx, y + 0.005, cz - 1, 5, 4); box(2, 2.6, 0.7, darkWood, r.x0 + 1.6, y, r.z1 - 0.6); block(r.x0 + 1.6, r.z1 - 0.6, 1, y, 2.6); chest(cx + 4.4, y, r.z1 - 1); maid(cx - 3.4, y, cz, Math.PI / 2, 'west1'); },
    guest(r, y, cx, cz) { bed(cx - 3, y, r.z1 - 1.6, navy); bed(cx + 3, y, r.z1 - 1.6, navy); table(cx, cz - 1.5, y, 0.8, 2); },
    treasury(r, y, cx, cz) {
      for (const [dx, dz] of [[-4, 3.6], [-1.6, 4], [1.6, 4], [4, 3.6]]) chest(cx + dx, y, cz + dz);
      for (const [dx, dz] of [[-3, 0], [3, 0.6], [0, 1.6]]) { const pile = new THREE.Mesh(new THREE.ConeGeometry(0.8, 0.7, 12), gold); pile.position.set(cx + dx, y + 0.35, cz + dz); add(pile); block(cx + dx, cz + dz, 0.7, y, 0.7); }
      cyl(0.3, 0.4, 1.1, white, cx, y, cz - 2, 10); const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.28), mat('#7fe0ff', { emissive: '#3fb0ff', emissiveIntensity: 1.4 })); gem.position.set(cx, y + 1.5, cz - 2); add(gem); block(cx, cz - 2, 0.45, y, 1.6);
    },
    study(r, y, cx, cz) { box(2.6, 0.85, 1.2, darkWood, cx, y, cz); block(cx - 0.6, cz, 0.8, y, 1); block(cx + 0.6, cz, 0.8, y, 1); chair(cx, cz - 1.3, y, 0); bookcase(cx - 4, y, r.z0 + 0.45, 0); bookcase(cx + 4, y, r.z0 + 0.45, 0); rug(cx, y + 0.005, cz, 5, 4, navy); },
    portraits(r, y, cx, cz) { for (let i = 0; i < 4; i++) portrait(i + 1, 1.8, cx - 4.5 + i * 3, y + 3.6, r.z0 + 0.2, 0); box(3, 0.45, 0.7, darkWood, cx, y, cz + 1); block(cx - 0.8, cz + 1, 0.5, y, 0.6); block(cx + 0.8, cz + 1, 0.5, y, 0.6); for (const dx of [-0.8, 0.8]) k.seats.push({ x: OX + cx + dx, z: OZ + cz + 1, y, heading: Math.PI }); },
    trophies(r, y, cx, cz) { for (const dx of [-4.4, -1.5, 1.5, 4.4]) armourStand(cx + dx, y, r.z0 + 1, 0, dx > 0 ? gold : iron); banner(cx - 3, y + 1.6, r.z0 + 0.2, 0, 3, navy); banner(cx + 3, y + 1.6, r.z0 + 0.2, 0, 3); },
  };
  for (const s of [1, -1]) for (const f of [0, 1]) {
    const y = f ? UP_Y : 0, ch = WING.h[f], xa = s > 0 ? HALL.x1 : -HALL.x1 - WING.len, xb = xa + WING.len, area = `${s > 0 ? 'east' : 'west'}${f}`;
    const here = P.ROOMS.filter((r) => r.side === s && r.floor === f);
    flat(xa, xb, WING.z0, WING.z1, y, f ? parquet : marble);
    box(WING.len - 1, 0.03, 2.6, s > 0 ? red : navy, (xa + xb) / 2, y, (WING.z0 + WING.z1) / 2);
    ceiling(xa, xb, WING.z0, WING.z1, y + ch);
    // (the hallway's end is open: it runs on into the Long Hall)
    for (const z of [WING.z0 + 0.2, WING.z1 - 0.2]) box(0.5, ch, 0.36, gold, s > 0 ? xb : xa, y, z);
    for (const row of ['n', 's']) {
      const z = row === 'n' ? WING.z1 : WING.z0, mine = here.filter((r) => r.row === row);
      wall(xa, z, xb, z, y, ch, mine.map((r) => [r.door.x - 0.8 - xa, r.door.x + 0.8 - xa]));
    }
    for (const x of [8, 20, 32]) lamp(xa + (s > 0 ? x : WING.len - x), y + ch - 0.9, 17, 26, 20);
    for (const r of here) {
      const cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, out = r.row === 'n' ? r.z1 : r.z0, far = s > 0 ? r.x1 : r.x0, side = r.row === 'n' ? -1 : 1;
      flat(r.x0, r.x1, r.z0, r.z1, y, f ? parquet : paving);
      ceiling(r.x0, r.x1, r.z0, r.z1, y + WING.roomH);
      wall(r.x0, out, r.x1, out, y, WING.roomH);
      wall(far, r.z0, far, r.z1, y, WING.roomH);
      swingDoor(r.door.x, y, r.door.z, 1.6);
      plaque(r.name, r.door.x, y + 3.25, r.door.z + side * 0.18, side > 0 ? 0 : Math.PI);
      lamp(cx, y + 4.2, cz, 30, 20);
      (furnish[r.rent ? 'chamber' : r.id])(r, y, cx, cz);
      const rect = { x0: OX + r.x0, x1: OX + r.x1, z0: OZ + r.z0, z1: OZ + r.z1, y };
      if (r.rent) k.rooms.push({ ...CASTLE_ROOMS.find((q) => q.id === r.id), ...rect, door: { x: OX + r.door.x, z: OZ + r.door.z + side * 1.2 } });
      else k.nooks.push(rect);
      // the Council Chamber's own guards, one each side of its door
      if (r.id === 'council') for (const dx of [-1.7, 1.7]) guard(r.door.x + dx, y, r.door.z + side * 0.8, Math.PI, area, 'Council Guard');
    }
    if (f) maid(xa + (s > 0 ? 14 : WING.len - 14), y, 15, 0, area);
    // a painting or two along the hallway
    portrait(s + f + 2, 1.5, xa + WING.len / 2 - 3.3, y + 3.2, WING.z0 + 0.2, 0); portrait(s + f + 4, 1.5, xa + WING.len / 2 + 3.3, y + 3.2, WING.z1 - 0.2, Math.PI);
  }

  // ================= the Long Halls: round the back of the castle, joining the two wings =================
  {
    const [E, , X] = P.LONG_HALLS, xi = E.x0, xo = E.x1, zs = E.z0, zb = X.z0, zn = X.z1, zc = (zb + zn) / 2, rooms = WING.z1 + WING.depth;
    for (const f of [0, 1]) {
      const y = f ? UP_Y : 0, ch = WING.h[f], floor = f ? parquet : marble, area = `long${f}`;
      // the Cross Hall, behind the Throne Hall
      flat(-xo, xo, zb, zn, y, floor); ceiling(-xo, xo, zb, zn, y + ch);
      box(2 * xo - 1, 0.03, 2.6, red, 0, y, zc);
      wall(-xo, zn, xo, zn, y, ch);
      for (const x of [-56, -40, -24, -8, 8, 24, 40, 56]) windowAt(2, 3, x, y + 3.4, zn, Math.PI);
      for (const x of [-67.5, -45, -22.5, 0, 22.5, 45, 67.5]) lamp(x, y + ch - 0.9, zc, 26, 20);
      plaque('Cross Hall', 0, y + 4.7, zn - 0.18, Math.PI, 3);
      portrait(f, 2.4, 0, y + 3.5, zb + 0.2, 0);
      for (const dx of [-3, 3]) (f ? armourStand : guard)(dx, y, zb + 0.9, 0, f ? gold : area);
      for (const s of [1, -1]) {
        // a Long Hall from the end of the wing's hallway to the Cross Hall (upstairs in the east
        // the stairs to the third floor go up from its end)
        const a = s > 0 ? xi : -xo, b = a + xo - xi, xm = (a + b) / 2, stairs = s > 0 && f;
        flat(a, b, zs, zb, y, floor); ceiling(a, b, zs, zb, y + ch);
        box(2.6, 0.03, zc - 1.3 - zs - 0.5, s > 0 ? red : navy, xm, y, (zs + 0.5 + zc - 1.3) / 2);
        wall(s * xo, stairs ? WING.z1 : zs, s * xo, zn, y, ch);
        wall(a, zs, b, zs, y, ch);
        // its inner wall: over the end wall of the wing's last room, then on to the Cross Hall,
        // and the Cross Hall's own as far as the Throne Hall's back wall
        box(0.3, ch - WING.roomH, WING.depth, ivory, s * xi, y + WING.roomH, WING.z1 + WING.depth / 2);
        wall(s * xi, rooms, s * xi, zb, y, ch);
        wall(s * xi, zb, s * THRONE.x1, zb, y, ch);
        if (!stairs) plaque(s > 0 ? 'East Long Hall' : 'West Long Hall', s * (xo - 0.18), y + 4.5, 17, -s * Math.PI / 2, 3.6);
        for (const z of [30, 42, 54, 66, 78]) windowAt(2, 3, s * xo, y + 3.4, z, -s * Math.PI / 2);
        for (const z of [17, 34, 50, 66, 80]) lamp(xm, y + ch - 0.9, z, 26, 20);
        for (const [i, z] of [44, 60, 76].entries()) portrait(i + f + (s > 0 ? 1 : 3), 1.5, s * (xi + 0.2), y + 3.2, z, s * Math.PI / 2);
        for (const z of [38, 52, 68]) {
          if (!f) { armourStand(s * (xi + 0.8), y, z, s * Math.PI / 2); continue; }
          box(0.6, 0.45, 3, white, s * (xi + 0.7), y, z); block(s * (xi + 0.7), z - 0.8, 0.45, y, 0.6); block(s * (xi + 0.7), z + 0.8, 0.45, y, 0.6);
          for (const dz of [-0.7, 0.7]) k.seats.push({ x: OX + s * (xi + 0.7), z: OZ + z + dz, y, heading: s * Math.PI / 2 });
        }
        for (const x of [24, 40, 56]) banner(s * x, y + 1.4, zb + 0.2, 0, 3.4, x === 40 ? navy : red);
      }
    }
    // over the stairs' mouth: the stairwell is taller than the hall it opens from
    box(0.3, TOP_Y + TOP_HALL.h - UP_Y - WING.h[1], WING.z1 - WING.z0, ivory, xo, UP_Y + WING.h[1], (WING.z0 + WING.z1) / 2);
    maid(-30, UP_Y, zc + 1.6, Math.PI, 'long1');
  }

  // ================= the third floor: the stairs, a hall, and the Crown Room =================
  {
    const S = TOP_STAIR, sd = (S.x1 - S.x0) / S.steps, zc = (S.z0 + S.z1) / 2, wide = S.z1 - S.z0;
    for (let i = 0; i < S.steps; i++) {
      const x = S.x0 + (i + 0.5) * sd, top = UP_Y + ((i + 1) / S.steps) * (TOP_Y - UP_Y);
      box(sd, top - UP_Y, wide, white, x, UP_Y, zc);
      box(sd, 0.03, 3, red, x, top, zc);
    }
    const H = TOP_HALL, C = CROWN, tall = TOP_Y - UP_Y + H.h;
    flat(S.x1, H.x1, H.z0, H.z1, TOP_Y, parquet);
    box(H.x1 - S.x1 - 0.6, 0.03, 3, red, (S.x1 + H.x1) / 2, TOP_Y, zc);
    wall(H.x0, H.z0, H.x1, H.z0, UP_Y, tall); wall(H.x0, H.z1, H.x1, H.z1, UP_Y, tall);
    ceiling(H.x0, H.x1, H.z0, H.z1, TOP_Y + H.h);
    plaque('To the Crown Room', H.x0 + 0.4, UP_Y + 4.6, H.z1 - 0.18, Math.PI, 3.6);
    portrait(4, 1.5, H.x0 + 16, TOP_Y + 3.2, H.z0 + 0.2, 0); portrait(2, 1.5, H.x0 + 20, TOP_Y + 3.2, H.z1 - 0.2, Math.PI);
    lamp(H.x0 + 6, TOP_Y + 3.4, zc, 26, 22); lamp(H.x0 + 20, TOP_Y + 4.8, zc, 26, 20);
    // the Crown Room: the Emperor's seat on its dais behind a great desk, where the realm is ruled
    flat(C.x0, C.x1, C.z0, C.z1, TOP_Y, marble);
    ceiling(C.x0, C.x1, C.z0, C.z1, TOP_Y + C.h);
    wall(C.x0, C.z0, C.x0, C.z1, TOP_Y, C.h, [[C.door.z - 1.3 - C.z0, C.door.z + 1.3 - C.z0, 0, 3.4]]);
    wall(C.x1, C.z0, C.x1, C.z1, TOP_Y, C.h); wall(C.x0, C.z0, C.x1, C.z0, TOP_Y, C.h); wall(C.x0, C.z1, C.x1, C.z1, TOP_Y, C.h);
    for (const z of [C.door.z - 1.3, C.door.z + 1.3]) box(0.5, 3.4, 0.3, gold, C.x0, TOP_Y, z);
    box(0.5, 0.3, 3.2, gold, C.x0, TOP_Y + 3.4, C.door.z);
    plaque('Crown Room', C.x0 - 0.18, TOP_Y + 4.4, C.door.z, -Math.PI / 2, 3.2);
    rug(C.x0 + 8, TOP_Y + 0.005, 17, 12, 4);
    box(4, 0.3, 6, white, C.x0 + 13.4, TOP_Y, 17); box(1.6, 0.7, 1.6, gold, C.x0 + 13.8, TOP_Y + 0.3, 17); box(0.3, 3.6, 1.8, gold, C.x0 + 14.7, TOP_Y + 0.3, 17); box(0.1, 2.4, 1.2, red, C.x0 + 14.52, TOP_Y + 1, 17);
    for (const dz of [-2, 0, 2]) block(C.x0 + 14, 17 + dz, 1.2, TOP_Y, 2);
    box(1.3, 0.95, 3.6, darkWood, C.x0 + 10.6, TOP_Y, 17); box(1.5, 0.08, 3.8, gold, C.x0 + 10.6, TOP_Y + 0.95, 17); box(0.6, 0.04, 0.8, linen, C.x0 + 10.6, TOP_Y + 1.03, 16.4);
    for (const dz of [-1.2, 0, 1.2]) block(C.x0 + 10.6, 17 + dz, 0.8, TOP_Y, 1.1);
    k.spots.push({ x: OX + C.x0 + 9, z: OZ + 17, y: TOP_Y, event: 'crown', r: 2.2 });
    for (const z of [12, 22]) windowAt(2, 3.6, C.x1, TOP_Y + 3.6, z, -Math.PI / 2);
    portrait(0, 2, C.x1 - 0.2, TOP_Y + 4.6, 17, -Math.PI / 2);
    bookcase(C.x0 + 4, TOP_Y, C.z0 + 0.45, 0); bookcase(C.x0 + 8, TOP_Y, C.z0 + 0.45, 0); banner(C.x0 + 4, TOP_Y + 1.6, C.z1 - 0.2, Math.PI, 4); banner(C.x0 + 9, TOP_Y + 1.6, C.z1 - 0.2, Math.PI, 4, navy);
    chandelier(C.x0 + 7, TOP_Y + 5.2, 17, 1.4, 60, 30);
    for (const dz of [-2.4, 2.4]) guard(C.x0 - 1, TOP_Y, C.door.z + dz, -Math.PI / 2, 'crown', 'Crown Guard');
  }
}
