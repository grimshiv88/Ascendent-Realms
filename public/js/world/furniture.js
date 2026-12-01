// The furniture of the homes (and, later, of the furniture shops): every piece drawn from parts in
// its house's own wood and cloth, sized for a body of 1.8 m and then scaled to whoever lives there
// (data/homes.mjs says what stands where). The pieces are still: the house joins them into a few
// meshes (merge.js), so a room full of furniture costs a handful of draw calls.
//
// Nothing here shows a creature: rugs, hangings and screens carry patterns, plants and maps only,
// and cups and plates are copper, glass or porcelain (never gold or silver).
import * as THREE from 'three';
import { onLayer } from './depthlayer.js';
import { seeded } from '../data/birth.mjs';
import { PIECES } from '../data/homes.mjs';
import { roundBoxGeo, cushionGeo, grainPair, weavePair, napPair, ashlarPair, marblePair } from './finish.js';

function canvasTex(size, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const shade = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return `#${c.getHexString()}`; };

// A pattern of borders, diamonds and stars (a rug, a hanging, a screen): never a creature
function patternTex(R, colors, round = false) {
  const [a, b, c, d] = colors;
  return canvasTex(256, (g, S) => {
    g.fillStyle = a; g.fillRect(0, 0, S, S);
    if (round) {
      for (let i = 6; i > 0; i--) { g.fillStyle = i % 2 ? b : c; g.beginPath(); g.arc(S / 2, S / 2, (S / 2) * (i / 6) - 4, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = d; g.lineWidth = 3;
      for (let k = 0; k < 16; k++) { const ang = (k / 16) * Math.PI * 2; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 + Math.cos(ang) * S * 0.45, S / 2 + Math.sin(ang) * S * 0.45); g.stroke(); }
      return;
    }
    // a border, a second border, a field of small diamonds and a medallion in the middle
    g.fillStyle = b; g.fillRect(8, 8, S - 16, S - 16);
    g.fillStyle = a; g.fillRect(22, 22, S - 44, S - 44);
    g.fillStyle = c; g.fillRect(30, 30, S - 60, S - 60);
    g.fillStyle = shade(c, 0.85);
    for (let y = 40; y < S - 40; y += 18) for (let x = 40 + ((y / 18) % 2) * 9; x < S - 40; x += 18) { g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 5, y); g.lineTo(x, y + 5); g.lineTo(x - 5, y); g.fill(); }
    g.fillStyle = d;
    g.beginPath(); g.moveTo(S / 2, S * 0.22); g.lineTo(S * 0.78, S / 2); g.lineTo(S / 2, S * 0.78); g.lineTo(S * 0.22, S / 2); g.fill();
    g.fillStyle = b;
    g.beginPath(); g.moveTo(S / 2, S * 0.32); g.lineTo(S * 0.68, S / 2); g.lineTo(S / 2, S * 0.68); g.lineTo(S * 0.32, S / 2); g.fill();
    // an eight-pointed star
    g.fillStyle = a; g.save(); g.translate(S / 2, S / 2);
    for (let k = 0; k < 2; k++) { g.rotate(Math.PI / 4); g.fillRect(-14, -14, 28, 28); }
    g.restore();
    // a tassel edge
    g.strokeStyle = shade(b, 1.2); g.lineWidth = 2;
    for (let x = 4; x < S; x += 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 7); g.moveTo(x, S); g.lineTo(x, S - 7); g.stroke(); }
    void R;
  }, false);
}
// a map of made-up lands: coasts, rivers and the roads between towns
function mapTex(seed) {
  return canvasTex(256, (g, S) => {
    const R = seeded(`map:${seed}`);
    g.fillStyle = '#d9c7a0'; g.fillRect(0, 0, S, S);
    g.fillStyle = '#9fb7b8';
    g.beginPath(); g.moveTo(0, S * 0.7);
    for (let x = 0; x <= S; x += 16) g.lineTo(x, S * (0.62 + R() * 0.12));
    g.lineTo(S, S); g.lineTo(0, S); g.fill();
    g.strokeStyle = '#7c9aa0'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(S * 0.2, 0); for (let y = 0; y < S * 0.66; y += 12) g.lineTo(S * 0.2 + Math.sin(y / 20) * 10 + R() * 4, y); g.stroke();
    g.fillStyle = '#7d8a5a';
    for (let i = 0; i < 18; i++) { const x = R() * S, y = R() * S * 0.55; g.beginPath(); g.moveTo(x, y - 8); g.lineTo(x + 6, y + 4); g.lineTo(x - 6, y + 4); g.fill(); }
    g.fillStyle = '#6a2a1a'; g.strokeStyle = 'rgba(80,40,20,0.6)'; g.setLineDash([4, 3]);
    const towns = Array.from({ length: 5 }, () => [S * 0.1 + R() * S * 0.8, S * 0.1 + R() * S * 0.5]);
    g.beginPath(); towns.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); g.setLineDash([]);
    for (const [x, y] of towns) { g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = '#5a3a1a'; g.lineWidth = 6; g.strokeRect(3, 3, S - 6, S - 6);
    // a compass rose (a star of eight points)
    g.fillStyle = '#5a3a1a'; g.save(); g.translate(S * 0.85, S * 0.15);
    for (let k = 0; k < 8; k++) { g.rotate(Math.PI / 4); g.beginPath(); g.moveTo(0, 0); g.lineTo(3, -4); g.lineTo(0, k % 2 ? -12 : -18); g.lineTo(-3, -4); g.fill(); }
    g.restore();
  }, false);
}

// Everything one house's furniture needs, in its own colours. `look` is homePlan's look.
export function furnitureKit(look) {
  const mats = [], texs = [];
  const M = new Map();
  const soft = new Set(), sharp = new Set(); // (the stuffed cloths, and the books: see boxGeo)
  const mat = (key, make) => { if (!M.has(key)) { const m = make(); mats.push(m); M.set(key, m); } return M.get(key); };
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.8, envMapIntensity: 0.6, ...o });
  // wood: grain you can see and feel in the light, a soft polish; cloth: weave (velvet nap in a
  // manor) with a sheen at its edges, as real cloth has
  const G = grainPair(), Wv = look.grand ? napPair() : weavePair();
  const woodLook = (c, rough) => std(c, { map: G.map, normalMap: G.normal, normalScale: new THREE.Vector2(0.35, 0.35), roughness: rough, envMapIntensity: 0.8 });
  const clothLook = (c) => new THREE.MeshPhysicalMaterial({ color: c, map: Wv.map, normalMap: Wv.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.9, sheen: 1, sheenRoughness: 0.45, sheenColor: new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.45), envMapIntensity: 0.3 });
  const W = {
    wood: mat('wood', () => woodLook(look.wood.wood, 0.5)),
    dark: mat('dark', () => woodLook(look.wood.dark, 0.55)),
    cloth: mat('cloth', () => clothLook(look.cloth)),
    cloth2: mat('cloth2', () => clothLook(look.cloth2)),
    linen: mat('linen', () => std('#efe9dc', { map: weavePair().map, normalMap: weavePair().normal, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.95, envMapIntensity: 0.2 })),
    straw: mat('straw', () => std('#c8a860', { roughness: 1 })),
    brass: mat('brass', () => std('#c8a040', { metalness: 0.8, roughness: 0.35 })),
    copper: mat('copper', () => std('#b87333', { metalness: 0.75, roughness: 0.35 })),
    iron: mat('iron', () => std('#3a3a40', { metalness: 0.6, roughness: 0.5 })),
    steel: mat('steel', () => std('#8a9098', { metalness: 0.8, roughness: 0.3 })),
    glass: mat('glass', () => std('#bcd8e0', { transparent: true, opacity: 0.35, roughness: 0.05, metalness: 0.1 })),
    mirror: mat('mirror', () => std('#cfd6dc', { metalness: 1, roughness: 0.05 })),
    porcelain: mat('porcelain', () => std('#f2efe8', { roughness: 0.25 })),
    blueware: mat('blueware', () => std('#3a5a9a', { roughness: 0.25 })),
    stone: mat('stone', () => std('#c8bfb0', { map: ashlarPair().map, normalMap: ashlarPair().normal, roughness: 0.9, envMapIntensity: 0.3 })),
    marble: mat('marble', () => std('#ffffff', { map: marblePair().map, normalMap: marblePair().normal, normalScale: new THREE.Vector2(0.2, 0.2), roughness: 0.18, envMapIntensity: 1 })),
    soot: mat('soot', () => std('#1a1612', { roughness: 1 })),
    ember: mat('ember', () => std('#ff7a20', { emissive: '#ff5a10', emissiveIntensity: 1.6 })),
    cell: mat('cell', () => std('#5ad8ff', { emissive: '#30b8ff', emissiveIntensity: 1.4, roughness: 0.3 })),
    cellDim: mat('cellDim', () => std('#4a6a7a', { metalness: 0.5, roughness: 0.4 })),
    glow: mat('glow', () => std('#ffe0a0', { emissive: '#ffb050', emissiveIntensity: 2 })),
    shadeCloth: mat('shade', () => std('#f0dcb0', { emissive: '#ffb050', emissiveIntensity: 0.5, side: THREE.DoubleSide })),
    pot: mat('pot', () => std('#a65a3a', { roughness: 0.9 })),
    soil: mat('soil', () => std('#3a2a1e', { roughness: 1 })),
    leaf: mat('leaf', () => std('#3f7a3a', { roughness: 0.8, side: THREE.DoubleSide })),
    leaf2: mat('leaf2', () => std('#5a9a44', { roughness: 0.8, side: THREE.DoubleSide })),
    bloom: mat('bloom', () => std(look.cloth2, { roughness: 0.6 })),
    paper: mat('paper', () => std('#f4efe2', { roughness: 1 })),
    ink: mat('ink', () => std('#1e1e2a', { roughness: 0.3 })),
    leather: mat('leather', () => std(shade(look.cloth, 0.55), { roughness: 0.6 })),
  };
  for (const m of [W.cloth, W.cloth2, W.linen]) soft.add(m);
  const books = ['#6e2a22', '#2a3e5e', '#2e4a2e', '#7a5a2a', '#4a2a4a', '#2a2a2a', '#8a6a3a', '#3a5a5a', '#5a2a2a'].map((c, i) => mat(`book${i}`, () => std(c, { roughness: 0.7 })));
  for (const m of books) sharp.add(m);
  const tex = (key, make) => { const m = mat(key, () => { const t = make(); texs.push(t); return std('#ffffff', { map: t, roughness: 0.95 }); }); return m; };
  const rugColours = [[look.cloth, shade(look.cloth2, 0.9), '#e8dcc0', shade(look.cloth, 0.6)], [shade(look.cloth2, 0.8), look.cloth, '#d8c8a0', '#2a2a3a']];

  // ---------- the parts, added to `g` (all sizes for a 1.8 m body) ----------
  let g = null;
  // (edges rounded as a joiner planes them; stuffed cloth much rounder; slips of trim stay sharp)
  const boxGeo = (w, h, d, m) => {
    const t = Math.min(w, h, d);
    if (soft.has(m)) return roundBoxGeo(w, h, d, Math.min(0.06, t * 0.32), 2, 0.5);
    if (t < 0.035 || sharp.has(m)) return new THREE.BoxGeometry(w, h, d); // (books on a shelf: plain, a whole wall of them would be 60,000 triangles rounded)
    return roundBoxGeo(w, h, d, Math.min(0.012, t * 0.15), 1, m === W.stone ? 1.4 : m === W.marble ? 1.2 : 0.6); // (stone in courses of about 35 cm)
  };
  const box = (w, h, d, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(boxGeo(w, h, d, m), m); o.position.set(x, y + h / 2, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  // a stuffed cushion, swelling a little in the middle
  const cushion = (w, h, d, m, x, y, z, rx = 0, ry = 0, puff = 0.3) => { const o = new THREE.Mesh(cushionGeo(w, h, d, Math.min(h * 0.45, 0.07), puff), m); o.position.set(x, y + h / 2, z); o.rotation.set(rx, ry, 0); g.add(o); return o; };
  const cyl = (r1, r2, h, m, x, y, z, n = 10, rx = 0, rz = 0) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, n), m); o.position.set(x, y + h / 2, z); o.rotation.set(rx, 0, rz); g.add(o); return o; };
  const ball = (r, m, x, y, z, sx = 1, sy = 1, sz = 1, n = 10) => { const o = new THREE.Mesh(new THREE.SphereGeometry(r, n, Math.max(6, n - 2)), m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o; };
  // a turned leg or post: a thick foot, a slim shaft and a ring near the top
  const turned = (x, z, h, r, m, y = 0) => { cyl(r * 1.25, r * 1.4, h * 0.08, m, x, y, z, 8); cyl(r * 0.8, r, h * 0.84, m, x, y + h * 0.08, z, 8); cyl(r * 1.2, r * 1.2, h * 0.04, m, x, y + h * 0.6, z, 8); cyl(r, r * 0.9, h * 0.08, m, x, y + h * 0.92, z, 8); };
  const knob = (x, y, z) => ball(0.025, W.brass, x, y, z, 1, 1, 1, 6);
  // a panel set into a door or drawer front: a frame of four strips
  const panel = (w, h, x, y, z, m = W.dark) => { box(w, 0.03, 0.02, m, x, y, z); box(w, 0.03, 0.02, m, x, y + h - 0.03, z); box(0.03, h, 0.02, m, x - w / 2 + 0.015, y, z); box(0.03, h, 0.02, m, x + w / 2 - 0.015, y, z); };
  const R0 = seeded(`kit:${look.wood.name}:${look.cloth}`);
  const R = () => R0();
  // a row of books along a shelf from x0 to x1 at height y, d deep
  function bookRow(x0, x1, y, z, d, maxH) {
    let x = x0 + 0.02;
    while (x < x1 - 0.05) {
      const w = 0.03 + R() * 0.04, h = maxH * (0.62 + R() * 0.36);
      if (R() < 0.08) { x += 0.06; continue; } // (a gap on the shelf)
      const lean = R() < 0.07 && x + 0.15 < x1 ? 0.25 : 0;
      box(w, h, d * (0.75 + R() * 0.2), books[Math.floor(R() * books.length)], x + w / 2, y, z, 0, 0, -lean);
      x += w + 0.004 + lean * 0.1;
    }
  }
  const cellAt = (x, y, z, lit = true, r = 0.035, h = 0.12) => { cyl(r, r, h, lit ? W.cell : W.cellDim, x, y, z, 8); cyl(r * 0.6, r * 0.6, 0.015, W.steel, x, y + h, z, 6); };
  const vase = (x, y, z, flowers = true) => {
    cyl(0.05, 0.07, 0.04, W.blueware, x, y, z, 10); ball(0.08, W.blueware, x, y + 0.11, z, 1, 1.1, 1); cyl(0.04, 0.035, 0.1, W.blueware, x, y + 0.18, z, 10);
    if (flowers) for (let i = 0; i < 5; i++) { const a = i * 1.3, r = 0.05; cyl(0.004, 0.004, 0.18, W.leaf, x + Math.cos(a) * r * 0.5, y + 0.25, z + Math.sin(a) * r * 0.5, 4); ball(0.03, W.bloom, x + Math.cos(a) * r, y + 0.45, z + Math.sin(a) * r, 1, 0.7, 1, 6); }
  };
  const candle = (x, y, z) => { cyl(0.035, 0.05, 0.02, W.copper, x, y, z, 8); cyl(0.012, 0.015, 0.16, W.copper, x, y + 0.02, z, 6); cyl(0.04, 0.03, 0.02, W.copper, x, y + 0.18, z, 8); cyl(0.014, 0.014, 0.08, W.linen, x, y + 0.2, z, 6); ball(0.012, W.glow, x, y + 0.3, z, 1, 1.6, 1, 6); };
  const leaves = (x, y, z, r, n) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + R(), tilt = 0.5 + R() * 0.7; const l = ball(r * 0.34, i % 2 ? W.leaf : W.leaf2, x + Math.cos(a) * r * 0.45, y + R() * r * 0.4, z + Math.sin(a) * r * 0.45, 0.45, 1.6, 0.18, 6); l.rotation.set(Math.sin(a) * tilt, -a, Math.cos(a) * tilt); } };

  // ---------- the pieces: each built facing +z, its middle at x = 0, z = 0 ----------
  // `q`: the piece from the plan; `ceil`: the room's ceiling over the floor; returns what the house
  // needs to know: where you sit or lie, and any light it gives
  const out = { seat: null, bed: null, light: null };
  const P = {
    pallet() {
      for (const x of [-0.35, 0, 0.35]) box(0.12, 0.08, 1.9, W.dark, x, 0, 0);
      box(0.86, 0.16, 1.84, W.straw, 0, 0.08, 0);
      box(0.84, 0.05, 1.1, W.cloth2, 0, 0.24, 0.32, 0, 0, 0.02);
      box(0.84, 0.07, 0.25, W.cloth2, 0, 0.24, -0.15); // (the blanket turned back)
      box(0.5, 0.1, 0.32, W.linen, 0, 0.24, -0.7);
      out.bed = { y: 0.3, len: 1.9 };
    },
    bed_single() { bedFrame(1.0, 2.1, 0.95, 0.55, false); out.bed = { y: 0.62, len: 2.1 }; },
    bed_double() { bedFrame(1.7, 2.2, 1.15, 0.6, false); out.bed = { y: 0.65, len: 2.2 }; },
    bed_four() { bedFrame(1.9, 2.3, 1.3, 0.62, true); out.bed = { y: 0.68, len: 2.3 }; },
    nightstand() {
      for (const [x, z] of [[-0.21, -0.18], [0.21, -0.18], [-0.21, 0.18], [0.21, 0.18]]) box(0.04, 0.12, 0.04, W.dark, x, 0, z);
      box(0.48, 0.44, 0.42, W.wood, 0, 0.12, 0);
      box(0.52, 0.03, 0.46, W.dark, 0, 0.56, 0);
      panel(0.4, 0.16, 0, 0.36, 0.215); knob(0, 0.44, 0.235);
      panel(0.4, 0.16, 0, 0.15, 0.215); knob(0, 0.23, 0.235);
      // a little glass lamp, and a book
      cyl(0.05, 0.06, 0.03, W.brass, 0.1, 0.59, -0.05, 8); ball(0.06, W.glow, 0.1, 0.7, -0.05);
      box(0.14, 0.03, 0.2, books[1], -0.1, 0.59, 0.04, 0, 0.3);
    },
    wardrobe() {
      box(1.3, 0.1, 0.6, W.dark, 0, 0, 0);
      box(1.24, 1.86, 0.56, W.wood, 0, 0.1, 0);
      box(1.36, 0.12, 0.66, W.dark, 0, 1.96, 0); box(1.3, 0.04, 0.62, W.dark, 0, 1.92, 0); // the crown
      for (const sx of [-1, 1]) { panel(0.5, 0.75, sx * 0.31, 1.0, 0.285); panel(0.5, 0.7, sx * 0.31, 0.2, 0.285); box(0.02, 1.8, 0.02, W.dark, sx * 0.005, 0.13, 0.285); }
      for (const sx of [-1, 1]) box(0.025, 0.18, 0.03, W.brass, sx * 0.05, 0.95, 0.3);
    },
    dresser() {
      box(1.2, 0.08, 0.5, W.dark, 0, 0, 0);
      box(1.16, 0.76, 0.46, W.wood, 0, 0.08, 0);
      box(1.22, 0.03, 0.52, W.dark, 0, 0.84, 0);
      for (let r = 0; r < 3; r++) { panel(1.06, 0.2, 0, 0.12 + r * 0.24, 0.235); for (const sx of [-1, 1]) knob(sx * 0.3, 0.22 + r * 0.24, 0.25); }
      // the mirror, in a carved frame on two posts
      for (const sx of [-1, 1]) box(0.05, 0.7, 0.05, W.dark, sx * 0.42, 0.87, -0.15);
      box(0.82, 0.62, 0.04, W.dark, 0, 0.95, -0.15); box(0.74, 0.54, 0.01, W.mirror, 0, 0.99, -0.125);
      box(0.9, 0.06, 0.05, W.dark, 0, 1.57, -0.15);
      // glass bottles and a little copper dish
      cyl(0.03, 0.04, 0.1, W.glass, -0.35, 0.87, 0.1, 8); cyl(0.025, 0.03, 0.14, W.glass, -0.27, 0.87, 0.08, 8);
      cyl(0.08, 0.06, 0.02, W.copper, 0.3, 0.87, 0.08, 12);
    },
    chest() { chestBody(1.0, 0.5, 0.55); },
    chest_small() { chestBody(0.8, 0.45, 0.5); },
    bookcase() {
      box(1.0, 2.0, 0.04, W.dark, 0, 0, -0.17);
      for (const sx of [-1, 1]) box(0.04, 2.0, 0.38, W.wood, sx * 0.48, 0, 0);
      box(1.06, 0.06, 0.42, W.dark, 0, 1.96, 0);
      box(0.96, 0.1, 0.36, W.dark, 0, 0, 0);
      for (let k = 0; k < 4; k++) { const y = 0.1 + k * 0.47; box(0.92, 0.025, 0.34, W.wood, 0, y, 0); bookRow(-0.46, 0.46, y + 0.025, 0, 0.26, 0.36); }
      box(0.92, 0.025, 0.34, W.wood, 0, 1.94 - 0.025, 0);
    },
    desk() { deskBody(1.3, 0.65, false); },
    desk_grand() { deskBody(1.6, 0.75, true); },
    chair() {
      const sh = 0.48;
      box(0.48, 0.05, 0.46, W.wood, 0, sh - 0.05, 0);
      box(0.4, 0.05, 0.38, W.cloth, 0, sh, 0.01);
      for (const [x, z] of [[-0.2, -0.19], [0.2, -0.19], [-0.2, 0.19], [0.2, 0.19]]) cyl(0.025, 0.03, sh - 0.05, W.dark, x, 0, z, 6);
      for (const x of [-0.2, 0.2]) cyl(0.025, 0.025, 0.5, W.dark, x, sh, -0.2, 6);
      for (const k of [0.16, 0.32]) box(0.4, 0.06, 0.03, W.wood, 0, sh + k, -0.2);
      box(0.46, 0.08, 0.04, W.dark, 0, sh + 0.46, -0.2);
      box(0.4, 0.03, 0.03, W.dark, 0, 0.14, 0.19);
      out.seat = { y: sh };
    },
    armchair() { upholstered(0.85, 0.85, 1); out.seat = { y: 0.45 }; },
    sofa() { upholstered(2.0, 0.9, 2); out.seat = { y: 0.45, wide: 1.6 }; },
    sofa_grand() { upholstered(2.2, 0.95, 3, true); out.seat = { y: 0.46, wide: 1.8 }; },
    stool() {
      cyl(0.19, 0.19, 0.05, W.wood, 0, 0.45, 0, 14);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; cyl(0.02, 0.025, 0.46, W.dark, Math.cos(a) * 0.13, 0, Math.sin(a) * 0.13, 6, Math.sin(a) * 0.1, -Math.cos(a) * 0.1); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 4, 14), W.dark); ring.rotation.x = Math.PI / 2; ring.position.y = 0.18; g.add(ring);
      out.seat = { y: 0.5 };
    },
    bench() {
      box(1.4, 0.06, 0.38, W.wood, 0, 0.42, 0);
      for (const sx of [-1, 1]) { box(0.06, 0.42, 0.32, W.dark, sx * 0.56, 0, 0); box(0.08, 0.05, 0.36, W.dark, sx * 0.56, 0, 0); }
      box(1.06, 0.05, 0.04, W.dark, 0, 0.16, 0);
      out.seat = { y: 0.48, wide: 1.1 };
    },
    table_round() {
      cyl(0.6, 0.6, 0.05, W.wood, 0, 0.7, 0, 24); cyl(0.6, 0.58, 0.04, W.dark, 0, 0.67, 0, 24);
      cyl(0.07, 0.11, 0.6, W.dark, 0, 0.08, 0, 10);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; box(0.42, 0.06, 0.08, W.dark, Math.cos(a) * 0.2, 0.02, Math.sin(a) * 0.2, 0, -a); }
      vase(0, 0.75, 0);
    },
    table_square() { tableBody(1.0, 1.0, 0.75); vase(0, 0.75, 0); },
    table_crate() {
      crateBody(0.7, 0.62, 0.7);
      box(0.8, 0.04, 0.8, W.wood, 0, 0.62, 0);
      cyl(0.04, 0.05, 0.1, W.copper, 0.15, 0.66, 0.1, 8); // a copper cup
      cellAt(-0.18, 0.66, -0.12);
    },
    table_long() { tableBody(2.2, 0.95, 0.76, 6); box(2.0, 0.006, 0.34, W.cloth2, 0, 0.76, 0); candle(-0.55, 0.766, 0); vase(0, 0.766, 0); candle(0.55, 0.766, 0); },
    table_banquet() {
      tableBody(3.2, 1.1, 0.76, 8);
      box(3.0, 0.006, 0.4, W.cloth2, 0, 0.76, 0);
      for (const x of [-1.1, 1.1]) candelabra(x, 0.766, 0);
      vase(0, 0.766, 0);
      // a glass carafe and porcelain bowls down the middle
      for (const x of [-0.55, 0.55]) { cyl(0.11, 0.06, 0.06, W.porcelain, x, 0.766, 0.05, 14); cyl(0.04, 0.06, 0.2, W.glass, x, 0.766, -0.1, 10); }
    },
    table_low() {
      box(1.1, 0.05, 0.6, W.wood, 0, 0.4, 0); box(1.04, 0.06, 0.54, W.dark, 0, 0.34, 0);
      for (const [x, z] of [[-0.5, -0.25], [0.5, -0.25], [-0.5, 0.25], [0.5, 0.25]]) cyl(0.025, 0.035, 0.34, W.dark, x, 0, z, 6);
      box(1.0, 0.02, 0.5, W.wood, 0, 0.08, 0);
      box(0.22, 0.04, 0.16, books[2], -0.25, 0.45, 0, 0, 0.2); box(0.2, 0.04, 0.15, books[4], -0.25, 0.49, 0, 0, 0.05);
      cyl(0.12, 0.07, 0.06, W.copper, 0.25, 0.45, 0, 14);
    },
    sideboard() { sideboardBody(1.8, 0.5, 0.95); },
    sideboard_grand() { sideboardBody(2.0, 0.55, 1.0, true); },
    console() {
      box(1.2, 0.04, 0.4, W.wood, 0, 0.81, 0); box(1.14, 0.12, 0.34, W.wood, 0, 0.69, 0); panel(0.4, 0.09, 0, 0.705, 0.172); knob(0, 0.75, 0.18);
      for (const [x, z] of [[-0.54, -0.15], [0.54, -0.15], [-0.54, 0.15], [0.54, 0.15]]) turned(x, z, 0.69, 0.025, W.dark);
      box(1.06, 0.02, 0.3, W.dark, 0, 0.15, 0);
      vase(-0.3, 0.85, 0); cyl(0.05, 0.06, 0.03, W.brass, 0.3, 0.85, 0, 8); ball(0.07, W.glow, 0.3, 0.97, 0);
    },
    cabinet_glass() {
      box(1.4, 0.12, 0.5, W.dark, 0, 0, 0);
      box(1.36, 1.0, 0.46, W.wood, 0, 0.12, 0);
      for (const sx of [-1, 1]) { panel(0.6, 0.85, sx * 0.33, 0.2, 0.235); knob(sx * 0.06, 0.6, 0.25); }
      box(1.42, 0.04, 0.52, W.dark, 0, 1.12, 0);
      // the glass case above, with porcelain plates stood on edge and blue jars
      for (const sx of [-1, 1]) box(0.04, 0.8, 0.4, W.wood, sx * 0.66, 1.16, -0.02);
      box(1.36, 0.8, 0.02, W.dark, 0, 1.16, -0.21);
      for (const y of [1.16, 1.56]) box(1.28, 0.02, 0.36, W.wood, 0, y, -0.02);
      for (let i = 0; i < 4; i++) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.015, 18), i % 2 ? W.blueware : W.porcelain); p.rotation.x = Math.PI / 2 - 0.15; p.position.set(-0.45 + i * 0.3, 1.33, -0.12); g.add(p); }
      for (let i = 0; i < 3; i++) { ball(0.07, W.blueware, -0.35 + i * 0.35, 1.66, -0.02, 1, 1.2, 1); cyl(0.035, 0.03, 0.05, W.blueware, -0.35 + i * 0.35, 1.72, -0.02, 8); }
      box(1.3, 0.78, 0.01, W.glass, 0, 1.17, 0.18);
      box(1.42, 0.08, 0.5, W.dark, 0, 1.96, -0.02);
    },
    fireplace(q, ceil) { fireBody(1.8, 0.6, 1.4, ceil, false); },
    fireplace_grand(q, ceil) { fireBody(2.2, 0.7, 1.6, ceil, true); },
    cell_rack() {
      // a tall rack of energy cells charging in their slots, a cable down each side
      for (const sx of [-1, 1]) box(0.05, 1.8, 0.42, W.dark, sx * 0.575, 0, 0);
      box(1.2, 0.04, 0.42, W.dark, 0, 1.76, 0);
      box(1.1, 1.7, 0.02, W.iron, 0, 0.05, -0.2);
      for (let k = 0; k < 4; k++) {
        const y = 0.08 + k * 0.42;
        box(1.1, 0.03, 0.4, W.wood, 0, y, 0);
        box(1.1, 0.02, 0.02, W.steel, 0, y + 0.03, 0.17);
        for (let i = 0; i < 7; i++) cellAt(-0.45 + i * 0.15, y + 0.03, 0.02, R() < 0.8, 0.04, 0.16);
      }
      for (const sx of [-1, 1]) cyl(0.012, 0.012, 1.7, W.iron, sx * 0.52, 0.05, -0.17, 6);
    },
    cell_shelf() {
      // rough planks on posts, with a few cells and cans and a crate
      for (const [x, z] of [[-0.56, -0.18], [0.56, -0.18], [-0.56, 0.18], [0.56, 0.18]]) box(0.06, 1.4, 0.06, W.dark, x, 0, z);
      for (const y of [0.15, 0.7, 1.3]) box(1.2, 0.035, 0.42, W.wood, 0, y, 0, 0, 0, (R() - 0.5) * 0.02);
      for (let i = 0; i < 4; i++) cellAt(-0.4 + i * 0.22, 0.735, 0, R() < 0.6);
      for (let i = 0; i < 3; i++) cyl(0.045, 0.045, 0.12, W.copper, -0.3 + i * 0.25, 1.335, 0.02, 8);
      crateBody(0.5, 0.35, 0.36, -0.25, 0.185);
    },
    cell_cabinet() {
      box(1.0, 0.08, 0.46, W.dark, 0, 0, -0.01);
      box(0.98, 0.8, 0.48, W.wood, 0, 0.08, 0);
      box(1.02, 0.05, 0.52, W.marble, 0, 0.88, 0);
      for (const sx of [-1, 1]) { panel(0.42, 0.62, sx * 0.235, 0.15, 0.245); knob(sx * 0.05, 0.5, 0.255); }
      // a charging dock with three cells in it, and two copper canisters
      box(0.36, 0.06, 0.16, W.steel, -0.22, 0.93, -0.06);
      for (let i = 0; i < 3; i++) cellAt(-0.34 + i * 0.12, 0.99, -0.06);
      for (const x of [0.15, 0.3]) { cyl(0.05, 0.05, 0.16, W.copper, x, 0.93, -0.1, 10); cyl(0.052, 0.052, 0.02, W.copper, x, 1.09, -0.1, 10); }
    },
    workbench() {
      box(1.6, 0.08, 0.7, W.wood, 0, 0.84, 0);
      for (const [x, z] of [[-0.72, -0.28], [0.72, -0.28], [-0.72, 0.28], [0.72, 0.28]]) box(0.08, 0.84, 0.08, W.dark, x, 0, z);
      box(1.5, 0.03, 0.6, W.wood, 0, 0.2, 0);
      crateBody(0.45, 0.3, 0.4, -0.4, 0.23);
      // a vice at one end, and tools: a hammer, a wrench, a spanner rack on the back board
      box(0.16, 0.12, 0.18, W.iron, 0.66, 0.92, 0.22); box(0.02, 0.02, 0.24, W.steel, 0.66, 1.0, 0.36);
      box(0.25, 0.025, 0.03, W.dark, -0.2, 0.92, 0.1, 0, 0.4); box(0.05, 0.05, 0.1, W.iron, -0.3, 0.92, 0.05, 0, 0.4);
      box(0.2, 0.012, 0.035, W.steel, 0.15, 0.92, 0.18, 0, -0.3);
      box(1.5, 0.5, 0.03, W.wood, 0, 0.92, -0.33);
      for (let i = 0; i < 5; i++) box(0.02, 0.16 + i * 0.02, 0.012, W.steel, -0.5 + i * 0.12, 1.15, -0.31);
      cellAt(0.3, 0.92, -0.15);
    },
    coat_rack() {
      cyl(0.03, 0.035, 1.75, W.dark, 0, 0.05, 0, 8);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; box(0.36, 0.035, 0.05, W.dark, Math.cos(a) * 0.14, 0, Math.sin(a) * 0.14, 0, -a); }
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; cyl(0.01, 0.012, 0.16, W.brass, Math.cos(a) * 0.08, 1.6, Math.sin(a) * 0.08, 5, Math.sin(a) * 0.9, -Math.cos(a) * 0.9); }
      ball(0.04, W.dark, 0, 1.82, 0);
      // a cloak hanging from a hook
      const cl = box(0.4, 0.9, 0.06, W.cloth, 0.12, 0.7, 0.05, 0.08, 0, 0.05); cl.scale.set(1, 1, 1);
    },
    lamp_stand() {
      cyl(0.16, 0.18, 0.04, W.brass, 0, 0, 0, 14); cyl(0.015, 0.015, 1.35, W.brass, 0, 0.04, 0, 6);
      cyl(0.03, 0.03, 0.06, W.brass, 0, 0.7, 0, 8);
      ball(0.06, W.glow, 0, 1.43, 0);
      cyl(0.11, 0.2, 0.24, W.shadeCloth, 0, 1.35, 0, 14);
      out.light = { y: 1.45, power: 6, reach: 6 };
    },
    plant() {
      cyl(0.2, 0.15, 0.36, W.pot, 0, 0, 0, 12); cyl(0.22, 0.22, 0.04, W.pot, 0, 0.34, 0, 12);
      cyl(0.19, 0.19, 0.01, W.soil, 0, 0.36, 0, 12);
      cyl(0.015, 0.02, 0.4, W.dark, 0, 0.36, 0, 5);
      leaves(0, 0.62, 0, 0.55, 14); leaves(0, 0.9, 0, 0.4, 8);
    },
    mirror_stand() {
      for (const sx of [-1, 1]) { box(0.05, 1.6, 0.05, W.dark, sx * 0.27, 0, 0); box(0.06, 0.04, 0.36, W.dark, sx * 0.27, 0, 0); }
      const fr = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.04, 24), W.dark); fr.rotation.x = Math.PI / 2; fr.scale.set(1, 1, 1.9); fr.position.set(0, 1.0, 0); g.add(fr);
      const gl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.01, 24), W.mirror); gl.rotation.x = Math.PI / 2; gl.scale.set(1, 1, 1.9); gl.position.set(0, 1.0, 0.022); g.add(gl);
    },
    screen() {
      const pt = tex(`screen`, () => patternTex(R, [look.cloth, '#e8dcc0', shade(look.cloth2, 0.9), '#2a2a2a']));
      for (let i = 0; i < 3; i++) {
        const a = i === 1 ? 0 : (i ? -0.5 : 0.5), x = (i - 1) * 0.5;
        const fr = new THREE.Group(); fr.position.set(x, 0, (i === 1 ? 0 : -0.08)); fr.rotation.y = a; g.add(fr);
        const add = (o) => { fr.add(o); g.remove(o); };
        add(box(0.04, 1.7, 0.04, W.dark, -0.25, 0, 0)); add(box(0.04, 1.7, 0.04, W.dark, 0.25, 0, 0));
        add(box(0.5, 0.04, 0.04, W.dark, 0, 1.66, 0)); add(box(0.5, 0.04, 0.04, W.dark, 0, 0.12, 0));
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 1.48), pt); p.position.set(0, 0.9, 0); p.material.side = THREE.DoubleSide; fr.add(p);
      }
    },
    globe() {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; cyl(0.02, 0.02, 0.62, W.dark, Math.cos(a) * 0.18, 0, Math.sin(a) * 0.18, 6, Math.sin(a) * 0.25, -Math.cos(a) * 0.25); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.015, 6, 28), W.dark); ring.rotation.x = Math.PI / 2; ring.position.y = 0.6; g.add(ring);
      const sm = tex('globe', () => mapTex('globe'));
      const s = new THREE.Mesh(new THREE.SphereGeometry(0.22, 24, 16), sm); s.position.y = 0.86; s.rotation.z = 0.4; g.add(s);
      const mer = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.01, 6, 32), W.brass); mer.position.y = 0.86; mer.rotation.z = 0.4; g.add(mer);
    },
    crate() { crateBody(0.6, 0.6, 0.6); },
    rug(q, ceil, s) { flat(q.w / s, q.d / s, false, 0); },
    rug_round(q, ceil, s) { flat(q.w / s, q.d / s, true, 1); },
    runner(q, ceil, s) { flat(q.w / s, q.d / s, false, 1); },
    shelf() {
      box(1.2, 0.035, 0.28, W.wood, 0, 0, 0);
      for (const sx of [-1, 1]) box(0.03, 0.2, 0.22, W.dark, sx * 0.45, -0.2, -0.02);
      bookRow(-0.55, -0.05, 0.035, 0, 0.2, 0.24);
      cyl(0.05, 0.06, 0.14, W.blueware, 0.15, 0.035, 0, 10); cyl(0.045, 0.045, 0.1, W.copper, 0.32, 0.035, 0, 10); cyl(0.03, 0.035, 0.16, W.glass, 0.46, 0.035, 0, 8);
    },
    wall_map() {
      const m = tex(`map${Math.floor(R() * 4)}`, () => mapTex(look.cloth + R()));
      box(1.4, 0.9, 0.04, W.dark, 0, -0.45, 0);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), m); p.position.set(0, 0, 0.025); g.add(p);
    },
    tapestry() {
      const pt = tex('tapestry', () => patternTex(R, [shade(look.cloth, 0.8), '#d8c890', look.cloth2, '#1e1e2a']));
      cyl(0.03, 0.03, 1.8, W.brass, 0, 0, 0, 8, 0, Math.PI / 2); g.children[g.children.length - 1].position.set(0, 0.03, 0);
      for (const sx of [-1, 1]) ball(0.05, W.brass, sx * 0.92, 0.03, 0, 1, 1, 1, 8);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), pt); p.position.set(0, -1.1, 0.02); g.add(p);
    },
    lamp_wall() {
      box(0.12, 0.2, 0.04, W.brass, 0, -0.1, -0.13);
      box(0.03, 0.03, 0.2, W.brass, 0, 0, -0.04);
      cyl(0.08, 0.06, 0.04, W.brass, 0, -0.1, 0.07, 8); box(0.12, 0.18, 0.12, W.glass, 0, -0.06, 0.07); ball(0.04, W.glow, 0, 0.02, 0.07);
      cyl(0.04, 0.09, 0.05, W.brass, 0, 0.12, 0.07, 8);
      out.light = { y: 0.02, power: 5, reach: 6 };
    },
    lamp_hang(q, ceil) {
      const drop = Math.min(0.8, Math.max(0.3, ceil - 2.3));
      cyl(0.008, 0.008, drop, W.iron, 0, ceil - drop, 0, 4);
      cyl(0.16, 0.07, 0.06, W.brass, 0, ceil - drop - 0.02, 0, 10);
      box(0.2, 0.24, 0.2, W.glass, 0, ceil - drop - 0.26, 0); ball(0.06, W.glow, 0, ceil - drop - 0.15, 0);
      cyl(0.12, 0.12, 0.03, W.brass, 0, ceil - drop - 0.29, 0, 10);
      out.light = { y: ceil - drop - 0.15, power: 14, reach: 11 };
    },
    chandelier(q, ceil) {
      const top = q.y !== undefined ? q.y / q.s + 1.2 : ceil;
      const y = top - 1.1;
      cyl(0.012, 0.012, top - y - 0.3, W.brass, 0, y + 0.3, 0, 4);
      for (const [r, h] of [[0.75, 0], [0.45, 0.25]]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.025, 6, 28), W.brass); ring.rotation.x = Math.PI / 2; ring.position.y = y + h; g.add(ring);
        const n = Math.round(r * 12);
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; candle(Math.cos(a) * r, y + h, Math.sin(a) * r); }
      }
      ball(0.08, W.brass, 0, y + 0.1, 0); cyl(0.02, 0.04, 0.35, W.brass, 0, y - 0.25, 0, 8);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; ball(0.03, W.glass, Math.cos(a) * 0.6, y - 0.15, Math.sin(a) * 0.6, 1, 2.4, 1, 6); }
      out.light = { y: y + 0.2, power: 26, reach: 16 };
    },
  };

  // ---------- the bodies the pieces share ----------
  function bedFrame(w, len, head, foot, four) {
    const L = len / 2;
    // posts: tall at the head (-z), low at the foot (+z), or four tall posts with a canopy
    for (const sx of [-1, 1]) {
      turned(sx * (w / 2 - 0.04), -L + 0.04, four ? 2.4 : head + 0.1, 0.04, W.dark);
      turned(sx * (w / 2 - 0.04), L - 0.04, four ? 2.4 : foot, 0.04, W.dark);
      box(0.05, 0.14, len - 0.1, W.wood, sx * (w / 2 - 0.04), 0.22, 0);
    }
    // the headboard: a frame with a panel and a carved top rail; a lower footboard
    box(w - 0.08, head - 0.35, 0.05, W.wood, 0, 0.3, -L + 0.04);
    panel(w - 0.3, head - 0.55, 0, 0.4, -L + 0.07);
    box(w + 0.02, 0.08, 0.09, W.dark, 0, head - 0.05, -L + 0.04);
    if (four) box(w * 0.4, 0.12, 0.06, W.dark, 0, head + 0.03, -L + 0.04); // (its crest: a raised board)
    box(w - 0.08, foot - 0.3, 0.05, W.wood, 0, 0.26, L - 0.04);
    box(w + 0.02, 0.06, 0.08, W.dark, 0, foot - 0.04, L - 0.04);
    // slats, mattress, sheet, quilt turned back, pillows
    box(w - 0.1, 0.06, len - 0.12, W.dark, 0, 0.3, 0);
    box(w - 0.12, 0.2, len - 0.16, W.linen, 0, 0.36, 0);
    box(w - 0.08, 0.05, len * 0.62, W.cloth, 0, 0.55, L * 0.34, 0, 0, 0);
    for (const sx of [-1, 1]) box(0.02, 0.26, len * 0.62, W.cloth, sx * (w / 2 - 0.05), 0.33, L * 0.34);
    box(w - 0.06, 0.07, 0.22, W.linen, 0, 0.56, L * 0.34 - len * 0.31 + 0.1);
    box(w - 0.08, 0.02, 0.08, W.cloth2, 0, 0.6, L * 0.34 - len * 0.31 + 0.2); // a band of the second cloth along its top
    const n = w > 1.3 ? 2 : 1;
    for (let i = 0; i < n; i++) cushion(Math.min(0.7, (w / n) * 0.8), 0.15, 0.42, W.linen, n === 1 ? 0 : (i ? 1 : -1) * w * 0.24, 0.55, -L + 0.3, -0.22, 0, 1.0);
    if (four) {
      ball(0.1, W.cloth2, 0, 0.62, -L + 0.5, w * 4.5, 1, 1, 10); // (a bolster in front of the pillows)
      // the canopy: rails round the top and a cloth over them, and curtains tied back at each post
      for (const sx of [-1, 1]) box(0.06, 0.08, len, W.dark, sx * (w / 2 - 0.04), 2.32, 0);
      for (const sz of [-1, 1]) box(w, 0.08, 0.06, W.dark, 0, 2.32, sz * (L - 0.04));
      box(w - 0.04, 0.02, len - 0.04, W.cloth2, 0, 2.38, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        box(0.02, 0.22, len - 0.1, W.cloth2, sx * (w / 2 - 0.01), 2.12, 0); // the valance
        const c = box(0.2, 2.0, 0.1, W.cloth2, sx * (w / 2 - 0.12), 0.25, sz * (L - 0.14));
        c.scale.set(1, 1, 1); c.rotation.z = sx * 0.04;
        box(0.24, 0.04, 0.14, W.brass, sx * (w / 2 - 0.12), 1.0, sz * (L - 0.14)); // its tie-back
      }
    }
  }
  function chestBody(w, d, h) {
    box(w, h - 0.12, d, W.wood, 0, 0.04, 0);
    for (const sx of [-1, 1]) box(0.08, 0.04, d + 0.02, W.dark, sx * (w / 2 - 0.08), 0, 0);
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(d / 2, d / 2, w, 14, 1, false, 0, Math.PI), W.wood);
    lid.rotation.z = Math.PI / 2; lid.scale.set(0.45, 1, 1); lid.position.set(0, h - 0.08, 0); g.add(lid); // (a half round, lying along the chest)
    for (const x of [-w / 2 + 0.12, 0, w / 2 - 0.12]) { box(0.05, h - 0.1, d + 0.02, W.iron, x, 0.04, 0); }
    box(0.12, 0.14, 0.02, W.brass, 0, h - 0.28, d / 2 + 0.01); ball(0.02, W.iron, 0, h - 0.24, d / 2 + 0.025, 1, 1, 1, 6);
    for (const sx of [-1, 1]) box(0.03, 0.08, 0.16, W.iron, sx * (w / 2 + 0.01), h * 0.5, 0);
  }
  function deskBody(w, d, grand) {
    box(w, 0.05, d, W.wood, 0, 0.73, 0);
    if (grand) { box(w - 0.2, 0.006, d - 0.2, W.leather, 0, 0.78, 0); }
    // a pedestal of drawers (two, on the grand desk), legs on the other side
    const ped = (x) => { box(0.42, 0.7, d - 0.04, W.wood, x, 0.03, 0); for (let r = 0; r < 3; r++) { panel(0.36, 0.18, x, 0.08 + r * 0.22, d / 2 - 0.015); knob(x, 0.17 + r * 0.22, d / 2); } box(0.46, 0.04, d, W.dark, x, 0, 0); };
    ped(w / 2 - 0.23);
    if (grand) ped(-w / 2 + 0.23);
    else for (const z of [-d / 2 + 0.04, d / 2 - 0.04]) box(0.05, 0.73, 0.05, W.dark, -w / 2 + 0.05, 0, z);
    box(w - 0.9, 0.1, d - 0.06, W.wood, grand ? 0 : -0.2, 0.63, 0); panel(0.4, 0.07, grand ? 0 : -0.2, 0.645, d / 2 - 0.02);
    box(w - 0.04, 0.03, 0.04, W.dark, 0, 0.73, -d / 2 + 0.02);
    // on it: papers, a pen in its inkwell, books and a brass lamp
    box(0.21, 0.004, 0.3, W.paper, -0.1, 0.78, 0.05, 0, 0.12); box(0.21, 0.004, 0.3, W.paper, -0.05, 0.784, 0.02, 0, -0.05);
    cyl(0.03, 0.035, 0.05, W.ink, 0.2, 0.78, -0.1, 8); cyl(0.004, 0.004, 0.18, W.dark, 0.21, 0.82, -0.1, 4, 0.3, 0.2);
    box(0.16, 0.05, 0.22, books[0], -w / 2 + 0.25, 0.78, -0.12); box(0.15, 0.04, 0.2, books[3], -w / 2 + 0.25, 0.83, -0.12, 0, 0.15);
    cyl(0.06, 0.07, 0.03, W.brass, w / 2 - 0.2, 0.78, -d / 2 + 0.16, 10); cyl(0.01, 0.01, 0.28, W.brass, w / 2 - 0.2, 0.81, -d / 2 + 0.16, 5);
    cyl(0.05, 0.12, 0.12, W.shadeCloth, w / 2 - 0.2, 1.04, -d / 2 + 0.16, 12); ball(0.035, W.glow, w / 2 - 0.2, 1.06, -d / 2 + 0.16);
  }
  function upholstered(w, d, seats, grand = false) {
    const legH = 0.12;
    // turned bun feet in the dark wood
    for (const [x, z] of [[-w / 2 + 0.09, -d / 2 + 0.09], [w / 2 - 0.09, -d / 2 + 0.09], [-w / 2 + 0.09, d / 2 - 0.09], [w / 2 - 0.09, d / 2 - 0.09]]) { ball(0.045, W.dark, x, legH * 0.55, z, 1, 1.1, 1, 10); cyl(0.028, 0.02, legH * 0.5, W.dark, x, 0, z, 8); }
    // the stuffed base, a wooden apron along its front, piping along its foot
    box(w, 0.26, d, W.cloth, 0, legH, 0);
    box(w - 0.1, 0.05, 0.04, W.dark, 0, legH - 0.01, d / 2 - 0.01);
    const pipe = (len, x, y, z, ry) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, len, 2, 6), W.cloth2); o.rotation.set(0, ry, Math.PI / 2); o.position.set(x, y, z); g.add(o); };
    pipe(w - 0.04, 0, legH + 0.012, d / 2 - 0.004, 0);
    // the arms: stuffed sides whose tops scroll over outwards
    for (const sx of [-1, 1]) {
      box(0.17, 0.34, d - 0.02, W.cloth, sx * (w / 2 - 0.085), legH + 0.24, 0, 0, 0, sx * 0.04);
      const roll = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, d - 0.22, 3, 12), W.cloth); roll.rotation.x = Math.PI / 2; roll.position.set(sx * (w / 2 - 0.07), legH + 0.6, 0.01); g.add(roll);
      // the scroll's face at the front: a round panel with a button
      const face = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 18), W.cloth2); face.rotation.x = Math.PI / 2; face.position.set(sx * (w / 2 - 0.07), legH + 0.6, d / 2 - 0.0); g.add(face);
      ball(0.018, grand ? W.brass : W.cloth2, sx * (w / 2 - 0.07), legH + 0.6, d / 2 + 0.012, 1, 1, 0.6, 8);
    }
    // the back: a stuffed board leaning back a little, its top rounded over (a camel's hump on the grand)
    box(w - 0.06, 0.62, 0.2, W.cloth, 0, legH + 0.24, -d / 2 + 0.1, -0.1);
    if (grand) {
      cushion(w * 0.42, 0.2, 0.2, W.cloth, 0, legH + 0.78, -d / 2 + 0.06, -0.1, 0, 0.5);
      box(w + 0.02, 0.05, 0.1, W.dark, 0, legH + 0.9, -d / 2 + 0.02, -0.1); // its carved crest rail
      // deep buttoned tufting across the back, in brass
      for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) ball(0.013, W.brass, -w / 2 + 0.32 + (i + (j % 2) * 0.5) * ((w - 0.64) / 8), legH + 0.42 + j * 0.13, -d / 2 + 0.205 - j * 0.015, 1, 1, 0.7, 6);
    }
    // the seat cushions, side by side with a crease between, and the back cushions leaning on the back
    const cw = (w - 0.36) / seats;
    for (let i = 0; i < seats; i++) {
      const x = -w / 2 + 0.18 + cw * (i + 0.5);
      cushion(cw - 0.012, 0.13, d - 0.24, W.cloth2, x, legH + 0.25, 0.07, 0, 0, 0.35);
      if (!grand) cushion(cw - 0.03, 0.4, 0.15, W.cloth2, x, legH + 0.36, -d / 2 + 0.25, -0.16, 0, 0.45);
    }
    // throw pillows at the ends, set at an angle
    if (seats > 1) for (const sx of [-1, 1]) cushion(0.36, 0.34, 0.12, sx < 0 ? W.linen : W.cloth, sx * (w / 2 - 0.36), legH + 0.37, -d / 2 + (grand ? 0.28 : 0.38), -0.25, sx * 0.35, 0.8);
  }
  function tableBody(w, d, h, legs = 4) {
    box(w, 0.05, d, W.wood, 0, h - 0.05, 0);
    box(w - 0.12, 0.1, d - 0.12, W.dark, 0, h - 0.15, 0);
    const per = legs / 2;
    for (let i = 0; i < per; i++) for (const sz of [-1, 1]) turned(-w / 2 + 0.08 + (i * (w - 0.16)) / Math.max(1, per - 1), sz * (d / 2 - 0.08), h - 0.15, 0.035, W.dark);
    box(w - 0.2, 0.04, 0.05, W.dark, 0, 0.18, 0);
  }
  function sideboardBody(w, d, h, grand = false) {
    box(w, 0.1, d, W.dark, 0, 0, 0);
    box(w - 0.04, h - 0.14, d - 0.04, W.wood, 0, 0.1, 0);
    box(w + 0.04, 0.04, d + 0.04, grand ? W.marble : W.dark, 0, h - 0.04, 0);
    const doors = grand ? 4 : 3, dw = (w - 0.1) / doors;
    for (let i = 0; i < doors; i++) { const x = -w / 2 + 0.05 + dw * (i + 0.5); panel(dw - 0.06, 0.18, x, h - 0.36, d / 2 - 0.01); knob(x, h - 0.27, d / 2); panel(dw - 0.06, h - 0.56, x, 0.16, d / 2 - 0.01); knob(x + dw * 0.3, 0.42, d / 2); }
    // on top: a copper tray of glass cups, porcelain jars and flowers
    box(0.4, 0.015, 0.26, W.copper, -w * 0.25, h, 0);
    for (let i = 0; i < 4; i++) cyl(0.025, 0.02, 0.07, W.glass, -w * 0.25 - 0.12 + i * 0.08, h + 0.015, 0.04, 8);
    cyl(0.04, 0.055, 0.22, W.glass, -w * 0.25 + 0.1, h + 0.015, -0.06, 10);
    vase(0, h, 0);
    for (const x of [w * 0.22, w * 0.34]) { ball(0.08, W.porcelain, x, h + 0.08, -0.04, 1, 1.15, 1); cyl(0.04, 0.035, 0.05, W.porcelain, x, h + 0.16, -0.04, 8); }
    if (grand) for (const x of [-w * 0.45, w * 0.45]) candle(x, h, -0.05);
  }
  function fireBody(w, d, h, ceil, grand) {
    const stone = grand ? W.marble : W.stone;
    // the chimney breast to the ceiling, the surround, the mantel and the hearth
    box(w, Math.max(0.3, ceil - h), d * 0.7, stone, 0, h, -d * 0.15);
    for (const sx of [-1, 1]) box(w * 0.2, h - 0.1, d, stone, sx * (w * 0.4), 0.1, 0);
    box(w, h * 0.22, d, stone, 0, h * 0.78, 0);
    box(w + 0.2, 0.08, d + 0.15, grand ? W.dark : stone, 0, h, 0.03);
    if (grand) for (const sx of [-1, 1]) { cyl(0.06, 0.07, h * 0.76, W.marble, sx * (w * 0.4), 0.1, d / 2 + 0.03, 12); }
    box(w + 0.3, 0.1, d + 0.4, stone, 0, 0, 0.15);
    // the fire box: soot black, with a grate, logs and glowing embers
    box(w * 0.6, h * 0.76 - 0.1, 0.04, W.soot, 0, 0.1, -d / 2 + 0.06);
    box(w * 0.6, 0.02, d - 0.1, W.soot, 0, 0.1, 0);
    for (let i = 0; i < 4; i++) box(0.02, 0.15, d * 0.6, W.iron, -w * 0.2 + i * w * 0.13, 0.12, 0);
    for (let i = 0; i < 3; i++) { const l = cyl(0.05, 0.05, w * 0.4, W.dark, 0, 0.2 + i * 0.07, (i - 1) * 0.08, 8, 0, Math.PI / 2); l.rotation.y = (i - 1) * 0.25; }
    for (let i = 0; i < 7; i++) ball(0.04 + R() * 0.04, W.ember, (R() - 0.5) * w * 0.4, 0.16, (R() - 0.5) * d * 0.4, 1, 0.5, 1, 6);
    // on the mantel: candles in copper sticks, a blue jar and a small clock face
    candle(-w * 0.38, h + 0.08, 0.02); candle(w * 0.38, h + 0.08, 0.02);
    ball(0.07, W.blueware, -w * 0.18, h + 0.15, 0, 1, 1.2, 1);
    box(0.22, 0.26, 0.1, W.dark, w * 0.12, h + 0.08, 0); cyl(0.07, 0.07, 0.01, W.porcelain, w * 0.12, h + 0.2, 0.055, 16, Math.PI / 2);
    out.light = { y: 0.4, z: 0.3, power: 10, reach: 8, fire: true };
  }
  function crateBody(w, h, d, x = 0, z = 0) {
    for (const y of [0, h - 0.06]) for (const sz of [-1, 1]) box(w, 0.06, 0.03, W.wood, x, y, z + sz * (d / 2 - 0.015));
    for (let i = 0; i < 3; i++) for (const sz of [-1, 1]) box(w - 0.02, (h - 0.14) / 3 - 0.02, 0.025, W.wood, x, 0.07 + i * ((h - 0.14) / 3), z + sz * (d / 2 - 0.015));
    for (const sx of [-1, 1]) box(0.03, h, d, W.wood, x + sx * (w / 2 - 0.015), 0, z);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, h, 0.05, W.dark, x + sx * (w / 2 - 0.025), 0, z + sz * (d / 2 - 0.025));
    box(w - 0.04, 0.02, d - 0.04, W.dark, x, 0.02, z);
  }
  function candelabra(x, y, z) {
    cyl(0.07, 0.09, 0.03, W.copper, x, y, z, 10); cyl(0.015, 0.02, 0.3, W.copper, x, y + 0.03, z, 6);
    box(0.4, 0.02, 0.02, W.copper, x, y + 0.3, z);
    for (const dx of [-0.19, 0, 0.19]) candle(x + dx, y + 0.3, z);
  }
  function flat(w, d, round, k) {
    const m = tex(`rug${k}${round}`, () => patternTex(R, rugColours[k % 2], round));
    const layered = onLayer(m, 2);
    const geo = round ? new THREE.CircleGeometry(Math.min(w, d) / 2, 36) : new THREE.PlaneGeometry(w, d);
    const o = new THREE.Mesh(geo, layered); o.rotation.x = -Math.PI / 2; o.position.y = 0.012; o.receiveShadow = true; g.add(o);
  }

  return {
    mats: W,
    // the piece `q` (from homePlan) as a group facing its way, scaled to its house; `ceil`: the
    // room's ceiling height above its floor. Returns { group, seat, bed, light } (local positions)
    build(q, ceil) {
      g = new THREE.Group();
      out.seat = out.bed = out.light = null;
      const s = q.s || 1;
      const make = P[q.kind];
      if (!make) return null;
      make(q, ceil / s, s);
      g.scale.setScalar(s);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = PIECES[q.kind][2] > 0.5; o.receiveShadow = true; } });
      return { group: g, seat: out.seat, bed: out.bed, light: out.light };
    },
    dispose() { for (const m of mats) m.dispose(); for (const t of texs) t.dispose(); },
  };
}
