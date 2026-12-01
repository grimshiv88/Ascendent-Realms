// The finish that makes a room look made rather than modelled: edges rounded the way a joiner
// planes them and an upholsterer stuffs them, surfaces with depth you can see in the light (wood
// grain, weave, plaster, board joints: normal maps drawn from the same pictures as their colours),
// the soft dark where things meet (under a chest, along the foot of a wall, in the ceiling's
// corners) and a warm room reflected in polished wood, glass and brass.
//
// Used by the homes (homeinterior.js) and their furniture (furniture.js). Everything is made once
// and shared: the shapes by size, the pictures by kind.
import * as THREE from 'three';
import { onLayer } from './depthlayer.js';

// ---------- rounded boxes ----------
// A box whose edges and corners are rounded by `r` (seg steps round each edge). The flat middle of
// each face is one quad; only the rounds add triangles (seg 1: 108 triangles, seg 2: 300).
// Its texture is laid by where it stands (merge.js `laid`, `per` metres to the picture), so grain and
// weave keep one size on every piece and run on across joins.
const ROUND = new Map();
// On a phone or tablet the rounds are lighter: one step round each edge for cloth too, and the
// smallest wooden edges left sharp (a manor is some 215,000 triangles on a computer)
let lean = false;
export function setLeanFinish(on) { lean = !!on; }
export function roundBoxGeo(w, h, d, r, seg = 1, per = 0.6) {
  if (lean) { seg = 1; if (r < 0.01) r = 0; }
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const key = `${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}|${r.toFixed(4)}|${seg}|${per}`;
  let geo = ROUND.get(key);
  if (geo) return geo;
  if (r < 0.002) { geo = new THREE.BoxGeometry(w, h, d); geo.userData.laid = per; ROUND.set(key, geo); return geo; }
  const n = seg * 2 + 1;
  const base = new THREE.BoxGeometry(1, 1, 1, n, n, n).toNonIndexed();
  const P = base.attributes.position.array, N = base.attributes.normal.array;
  const half = 0.5 / n, core = [w / 2 - r, h / 2 - r, d / 2 - r];
  const v = new THREE.Vector3();
  for (let i = 0; i < P.length; i += 3) {
    v.set(P[i] - Math.sign(P[i]) * half, P[i + 1] - Math.sign(P[i + 1]) * half, P[i + 2] - Math.sign(P[i + 2]) * half).normalize();
    for (let a = 0; a < 3; a++) {
      P[i + a] = core[a] * Math.sign(P[i + a]) + v.getComponent(a) * r;
      N[i + a] = v.getComponent(a);
    }
  }
  base.attributes.position.needsUpdate = true;
  base.userData.laid = per;
  ROUND.set(key, base);
  return base;
}
// a cushion: a rounded box whose top and bottom swell a little in the middle, as stuffing does
export function cushionGeo(w, h, d, r, puff = 0.25) {
  const key = `cushion|${w.toFixed(3)}|${h.toFixed(3)}|${d.toFixed(3)}|${r.toFixed(3)}|${puff}`;
  let geo = ROUND.get(key);
  if (geo) return geo;
  geo = roundBoxGeo(w, h, d, r, 2, 0.5).clone();
  const P = geo.attributes.position.array;
  for (let i = 0; i < P.length; i += 3) {
    const kx = 1 - Math.pow(Math.abs(P[i]) / (w / 2), 2), kz = 1 - Math.pow(Math.abs(P[i + 2]) / (d / 2), 2);
    P[i + 1] *= 1 + puff * Math.max(0, kx) * Math.max(0, kz);
  }
  geo.computeVertexNormals();
  geo.userData.laid = 0.5;
  ROUND.set(key, geo);
  return geo;
}

// ---------- pictures with depth ----------
// A normal map from a height picture drawn on a canvas (lighter = higher)
export function normalFromCanvas(src, strength = 2) {
  const S = src.width, g = src.getContext('2d');
  const px = g.getImageData(0, 0, S, S).data;
  const hgt = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) hgt[i] = (px[i * 4] + px[i * 4 + 1] + px[i * 4 + 2]) / 765;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const o = c.getContext('2d'), img = o.createImageData(S, S);
  const at = (x, y) => hgt[((y + S) % S) * S + ((x + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
    const l = Math.hypot(dx, dy, 1), k = (y * S + x) * 4;
    img.data[k] = (-dx / l * 0.5 + 0.5) * 255; img.data[k + 1] = (dy / l * 0.5 + 0.5) * 255; img.data[k + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[k + 3] = 255;
  }
  o.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}
// a canvas texture and its normal map, drawn once
export function texPair(size, draw, strength = 2) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return { map, normal: normalFromCanvas(c, strength) };
}
// a small seeded random (the pictures are the same every time)
const rnd = (seed) => { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

// lime plaster: soft clouds of lighter and darker, a few trowel sweeps, fine grit
let PLASTER = null;
export const plasterTex = () => (PLASTER ||= texPair(256, (g, S) => {
  const R = rnd(7);
  g.fillStyle = '#e2e2e2'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S, r = 8 + R() * 40, v = 200 + R() * 55; g.fillStyle = `rgba(${v},${v},${v},0.07)`; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill(); } }
  for (let i = 0; i < 26; i++) { const x = R() * S, y = R() * S, w = 30 + R() * 70, v = R() < 0.5 ? 245 : 200; g.strokeStyle = `rgba(${v},${v},${v},0.035)`; g.lineWidth = 10 + R() * 14; g.beginPath(); g.arc(x, y, w, R() * 6, R() * 6 + 1.2); g.stroke(); }
  const img = g.getImageData(0, 0, S, S);
  for (let i = 0; i < img.data.length; i += 4) { const n = (R() - 0.5) * 14; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; }
  g.putImageData(img, 0, 0);
}, 1.2));

// wood: long wavy grain with darker late-wood lines, pores and an odd knot
let GRAIN = null;
export const grainPair = () => (GRAIN ||= texPair(512, (g, S) => {
  const R = rnd(11);
  g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 140; i++) {
    const y = R() * S, w = 0.6 + R() * 2.6, a = 0.06 + R() * 0.2, ph = R() * 6, amp = 1.5 + R() * 4;
    g.strokeStyle = `rgba(70,70,70,${a})`; g.lineWidth = w;
    for (const oy of [-S, 0, S]) { g.beginPath(); for (let x = 0; x <= S; x += 8) { const yy = y + oy + Math.sin(x / 70 + ph) * amp + Math.sin(x / 23 + ph * 2) * amp * 0.25; x ? g.lineTo(x, yy) : g.moveTo(x, yy); } g.stroke(); }
  }
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(40,40,40,${0.08 + R() * 0.12})`; g.fillRect(R() * S, R() * S, 2 + R() * 4, 1); }
  for (let i = 0; i < 3; i++) { const x = R() * S, y = R() * S; for (let r = 2; r < 22; r += 2.5) { g.strokeStyle = `rgba(60,50,40,${0.3 - r / 90})`; g.lineWidth = 1.6; g.beginPath(); g.ellipse(x, y, r * 2.6, r, 0, 0, Math.PI * 2); g.stroke(); } }
}, 1.6));

// woven cloth: warp and weft over and under, a little slub
let WEAVE = null;
export const weavePair = () => (WEAVE ||= texPair(256, (g, S) => {
  const R = rnd(5);
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, S, S);
  const t = 4;
  for (let y = 0; y < S; y += t) for (let x = 0; x < S; x += t) {
    const over = ((x / t) + (y / t)) % 2 === 0, v = 205 + R() * 40;
    g.fillStyle = `rgb(${v},${v},${v})`;
    if (over) g.fillRect(x + 0.5, y, t - 1, t); else g.fillRect(x, y + 0.5, t, t - 1);
  }
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(0, R() * S, S, 1 + R() * 1.5); }
}, 2.4));

// velvet for the grand pieces: a deep nap that catches the light in soft streaks
let NAP = null;
export const napPair = () => (NAP ||= texPair(256, (g, S) => {
  const R = rnd(3);
  g.fillStyle = '#cfcfcf'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 900; i++) { const v = 170 + R() * 85; g.strokeStyle = `rgba(${v},${v},${v},0.18)`; g.lineWidth = 1 + R() * 3; const x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 10, y + 10 + R() * 20); g.stroke(); }
}, 0.8));

// ---------- the soft dark where things meet ----------
// a round blot of shade, dark in the middle and gone at the edge (under a piece of furniture)
let BLOT = null, EDGE = null;
const blotTex = () => (BLOT ||= (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})());
// a band of shade, dark along one edge and gone at the other (where a wall meets the floor)
const edgeTex = () => (EDGE ||= (() => {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
})());
// The shade materials (one each, shared): black, see-through by the picture's alpha (as `map`, so
// merge.js keeps the pieces' UVs when it joins them), never writing depth
let SHADE = null;
export function shadeMats() {
  if (SHADE) return SHADE;
  const m = (tex, o) => onLayer(new THREE.MeshBasicMaterial({ color: '#000000', map: tex, transparent: true, opacity: o, depthWrite: false }), 2);
  SHADE = { blot: m(blotTex(), 0.72), edge: m(edgeTex(), 0.5) };
  return SHADE;
}
// a blot of shade under a piece standing on the floor: w x d of it, a little bigger than it (laid
// just over the floor and its rugs, so the shade falls on a rug too)
const PLANE = new THREE.PlaneGeometry(1, 1);
const OVER = 0.018;
export function blotUnder(into, x, y, z, w, d, ry) {
  const o = new THREE.Mesh(PLANE, shadeMats().blot);
  o.rotation.set(-Math.PI / 2, 0, ry);
  o.scale.set(w * 1.3 + 0.25, d * 1.3 + 0.25, 1);
  o.position.set(x, y + OVER, z);
  into.add(o);
  return o;
}
// a band of shade `wide` across along a line from (x0, z0) to (x1, z1) at height y, dark at the line
// and fading out into the room on side n: `floor` lying on the floor, `ceil` across the ceiling,
// `wall` standing up the wall `out` in front of its face
export function edgeBand(into, x0, z0, x1, z1, y, n, wide, mode = 'floor', out = 0.004) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  if (len < 0.05) return;
  const o = new THREE.Mesh(PLANE, shadeMats().edge);
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, ry = Math.atan2(n[0], n[1]);
  o.scale.set(len, wide, 1);
  // (the picture is dark at its top edge, v = 1: that edge goes along the line)
  if (mode === 'wall') {
    o.rotation.set(0, ry, Math.PI, 'YXZ');
    o.position.set(cx + n[0] * out, y + wide / 2, cz + n[1] * out);
  } else {
    const down = mode === 'ceil';
    o.rotation.set(down ? Math.PI / 2 : -Math.PI / 2, down ? ry + Math.PI : ry, 0, 'YXZ');
    o.position.set(cx + n[0] * wide / 2, y + (down ? -OVER : OVER), cz + n[1] * wide / 2);
  }
  into.add(o);
}

// ---------- a warm room to reflect ----------
// Polished wood, glass and brass show a room round them: a lamplit one, warm above and dim below,
// with bright panes where windows would be. Made once for the renderer (PMREM).
let ROOM_ENV = null;
export function roomEnv(renderer) {
  if (ROOM_ENV) return ROOM_ENV;
  const sc = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 10), new THREE.MeshBasicMaterial({ color: '#4a3424', side: THREE.BackSide }));
  sc.add(box);
  const glow = (c, w, h, x, y, z, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); p.position.set(x, y, z); p.rotation.y = ry; sc.add(p); };
  glow('#fff0d0', 1.6, 2, -4.9, 0.5, 0, Math.PI / 2); glow('#dfe9ff', 1.6, 2, 4.9, 0.5, -2, Math.PI / 2); glow('#dfe9ff', 1.6, 2, 0, 0.5, -4.9);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffd9a0' })); lamp.position.set(0, 2, 0); sc.add(lamp);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ color: '#2a1a10' })); floor.rotation.x = -Math.PI / 2; floor.position.y = -2.45; sc.add(floor);
  const pm = new THREE.PMREMGenerator(renderer);
  ROOM_ENV = pm.fromScene(sc, 0.04).texture;
  pm.dispose();
  sc.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  return ROOM_ENV;
}

// ---------- cloth that hangs ----------
// A curtain w wide and h tall, hanging from its top edge (y = 0 down to -h) in soft pleats, gathered
// in at `tie` (a share of the way down from the top; 0 for none) by a tie-back
const CURTAINS = new Map();
export function curtainGeo(w, h, pleats = 5, depth = 0.05, tie = 0.62) {
  const key = `${w.toFixed(3)}|${h.toFixed(3)}|${pleats}|${depth.toFixed(3)}|${tie}`;
  let geo = CURTAINS.get(key);
  if (geo) return geo;
  geo = new THREE.PlaneGeometry(w, h, pleats * 6, 16);
  const P = geo.attributes.position.array;
  for (let i = 0; i < P.length; i += 3) {
    const u = P[i] / w + 0.5, down = 0.5 - P[i + 1] / h; // (0 at the top, 1 at the hem)
    // gathered in to a waist at the tie-back, falling out again below it
    const pull = tie ? Math.exp(-Math.pow((down - tie) / 0.16, 2)) * 0.62 : 0;
    const gx = P[i] * (1 - pull) - (w / 2) * pull * 0.6; // (drawn towards the side the tie is on)
    P[i] = gx;
    P[i + 1] -= h / 2;
    P[i + 2] = Math.sin(u * Math.PI * 2 * pleats) * depth * (1 + down * 0.4) * (1 - pull * 0.5) + pull * depth * 1.5;
  }
  geo.computeVertexNormals();
  CURTAINS.set(key, geo);
  return geo;
}

// ---------- stone ----------
// dressed stone in courses (a hearth and chimney breast): blocks with worn edges and chisel marks
let ASHLAR = null;
export const ashlarPair = () => (ASHLAR ||= texPair(256, (g, S) => {
  const R = rnd(23);
  g.fillStyle = '#6a6a6a'; g.fillRect(0, 0, S, S);
  const rows = 4, rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = r % 2 ? -S / 4 : 0;
    while (x < S) {
      const w = S / 2 * (0.7 + R() * 0.6), v = 175 + R() * 50;
      const gr = g.createLinearGradient(0, r * rh, 0, r * rh + rh);
      gr.addColorStop(0, `rgb(${v + 20},${v + 20},${v + 20})`); gr.addColorStop(1, `rgb(${v - 15},${v - 15},${v - 15})`);
      g.fillStyle = gr;
      for (const ox of [0, S]) g.fillRect(x + 3 - ox, r * rh + 3, w - 6, rh - 6);
      for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${R() < 0.5 ? 255 : 60},${R() < 0.5 ? 255 : 60},${R() < 0.5 ? 255 : 60},0.08)`; g.fillRect(x + R() * w, r * rh + 4 + R() * (rh - 8), 1 + R() * 5, 1 + R() * 2); }
      x += w;
    }
  }
}, 3));
// veined marble
let MARBLE = null;
export const marblePair = () => (MARBLE ||= texPair(256, (g, S) => {
  const R = rnd(31);
  g.fillStyle = '#eeeae4'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 9; i++) {
    const x0 = R() * S, y0 = R() * S, a = R() * Math.PI, len = 80 + R() * 140, bend = (R() - 0.5) * 60;
    const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len, mx = (x0 + x1) / 2 - Math.sin(a) * bend, my = (y0 + y1) / 2 + Math.cos(a) * bend;
    for (const [wd, al] of [[6, 0.04], [1.8, 0.1], [0.7, 0.18]]) { g.strokeStyle = `rgba(110,100,95,${al})`; g.lineWidth = wd; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke(); }
  }
}, 0.4));
