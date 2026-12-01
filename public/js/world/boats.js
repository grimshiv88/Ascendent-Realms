// Boats (rules in data/boats.mjs): the four hulls, drawn plank by plank, and sailing them.
//   - Board your boat with the Open key beside it: onto her deck, to walk about it (up her stairs
//     to her castles) like ground that moves with her; at her wheel or tiller the Open key takes the
//     helm (a Rowboat: you sit straight down at her oars). Forward sets the sail, Run sets every sail, back takes the way off her and then backs her;
//     left and right put the rudder over. A boat is heavy: she gathers way slowly, carries it a
//     long time, and only answers her rudder while she is moving.
//   - Sails work with the wind (the same wind that moves the trees): fastest with it on the beam
//     or the quarter, slow straight into it. The yards and booms swing to it.
//   - She rides on the swell, heels in a turn, leaves a wake, and goes aground where the water is
//     shallower than her hull is deep.
//   - Open again (or the Mount key) puts you ashore, onto a pier, or over the side to swim.
import { aAn } from '../data/words.mjs';
import * as THREE from 'three';
import { BOATS, HIRE_MS, seaAt, windShare, seaShare, boatItem, cleanBoatOut } from '../data/boats.mjs';
import { WORLD_BOUNDS } from '../data/world-layout.mjs';
import { mergeStill } from './merge.js';
import { WIND } from './trees.js';
import { keyName, codeFor } from '../data/controls.mjs';
import { planCourse, markBlocked } from '../data/seaways.mjs';
import { buildYacht, YACHT_SWELL, YACHT_WAY } from './yachts.js';

// ---------- timber, canvas and rope ----------
let MATS = null;
function plankTexture(seams, grain) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 256, 256);
  const rows = seams;
  for (let r = 0; r < rows; r++) {
    const y = (r * 256) / rows, h = 256 / rows;
    // every plank a little lighter or darker than the next, with a joint somewhere along it
    const v = 200 + ((r * 53) % 5) * 9;
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 256, h);
    for (let i = 0; i < grain; i++) {
      const gy = y + ((i * 37 + r * 11) % 97) / 97 * h, gx = ((i * 71 + r * 29) % 256);
      g.fillStyle = `rgba(0,0,0,${0.03 + ((i * 13) % 7) * 0.008})`; g.fillRect(gx, gy, 60 + ((i * 17) % 90), 1);
    }
    g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(0, y, 256, 2);
    g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(0, y + 2, 256, 1);
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect((r * 97) % 256, y, 2, h);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function canvasTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${0.015 + (i % 5) * 0.006})`; g.fillRect((i * 53) % 128, (i * 89) % 128, 1 + (i % 3), 1); }
  // the cloths of a sail are sewn side by side: a seam every panel
  for (let x = 0; x < 128; x += 32) { g.fillStyle = 'rgba(60,40,20,0.28)'; g.fillRect(x, 0, 2, 128); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function mats() {
  if (MATS) return MATS;
  const planks = plankTexture(8, 26), boards = plankTexture(8, 10), cloth = canvasTexture();
  const wood = (color, map = planks, rough = 0.82) => new THREE.MeshStandardMaterial({ color, map, roughness: rough, side: THREE.DoubleSide });
  const flat = (color, rough = 0.8, metal = 0) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
  MATS = {
    oak: wood('#8a6238'), tar: wood('#3a2a1e'), pine: wood('#b08a56'), deck: wood('#b79a6c', boards, 0.9),
    red: wood('#8e2f24'), blue: wood('#27456e'), ochre: wood('#c08a2e'), white: wood('#d9d2c0'),
    spar: flat('#9a7446', 0.75), rope: flat('#b9a67c', 0.95), iron: flat('#34343a', 0.55, 0.7), gold: flat('#d1a53c', 0.35, 0.85),
    glass: new THREE.MeshStandardMaterial({ color: '#f1c66a', emissive: '#c8892a', emissiveIntensity: 0.9, roughness: 0.4 }),
    sail: new THREE.MeshStandardMaterial({ color: '#e9dfc6', map: cloth, roughness: 0.95, side: THREE.DoubleSide }),
    sailRed: new THREE.MeshStandardMaterial({ color: '#b5382a', map: cloth, roughness: 0.95, side: THREE.DoubleSide }),
  };
  return MATS;
}

// ---------- the hull ----------
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// a line through points [[s, y], …], for the sheer (the top edge of the hull, stern to bow)
function lineAt(pts, s) {
  for (let i = 1; i < pts.length; i++) {
    if (s <= pts[i][0]) { const [s0, y0] = pts[i - 1], [s1, y1] = pts[i]; const k = clamp01((s - s0) / (s1 - s0 || 1)); return lerp(y0, y1, k * k * (3 - 2 * k)); }
  }
  return pts[pts.length - 1][1];
}
// The shape of a hull: at `s` along its length (0 at the stern, 1 at the stem) its half-breadth,
// its keel and its sheer; and across it, the curve of its side from keel to gunwale.
export function hullShape({ len, beam, draft, sheer, transom = 0.6, entry = 0.42, run = 0.3, fine = 0.7 }) {
  // (`fine`: how sharp her bow is in plan; a modern yacht's is finer than an old ship's bluff bows)
  const half = (s) => (beam / 2) * (s > 1 - entry ? Math.pow(Math.cos(((s - (1 - entry)) / entry) * Math.PI / 2), fine) : s < run ? transom + (1 - transom) * Math.pow(Math.sin((s / run) * Math.PI / 2), 0.8) : 1);
  const top = (s) => lineAt(sheer, s);
  const keel = (s) => {
    const bow = clamp01((s - 0.86) / 0.14), stern = clamp01((0.16 - s) / 0.16);
    return -draft + (top(s) * 0.3 + draft) * bow * bow + draft * 0.6 * stern * stern;
  };
  // a point of the side at `u` up the girth (0 keel, 1 gunwale)
  const side = (s, u) => { const a = u * Math.PI / 2, k = keel(s); return [half(s) * Math.pow(Math.sin(a), 0.55), k + (top(s) - k) * (1 - Math.pow(Math.cos(a), 1.4))]; };
  // how far out the side is at height y (for a deck that reaches the planking)
  const breadthAt = (s, y) => { const k = keel(s), f = clamp01((y - k) / (top(s) - k || 1)); return half(s) * Math.pow(Math.sin(Math.acos(Math.pow(1 - f, 1 / 1.4))), 0.55); };
  const z = (s) => (s - 0.5) * len;
  return { half, top, keel, side, breadthAt, z, len };
}
// The planking, from `u0` to `u1` up the girth (so the bottom can be tarred and the topsides painted)
export function plankingGeo(H, u0 = 0, u1 = 1, N = 36, M = 7) {
  const pos = [], uv = [], idx = [];
  for (const sd of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      for (let j = 0; j <= M; j++) {
        const u = lerp(u0, u1, j / M), [x, y] = H.side(s, u);
        pos.push(sd * x, y, H.z(s));
        uv.push(H.z(s) / 2.2, u * 7);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const a = base + i * (M + 1) + j, b = a + M + 1;
      if (sd > 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  // the transom: the flat stern, closed
  if (u0 === 0 && H.half(0) > 0.05) {
    const c = pos.length / 3;
    pos.push(0, (H.keel(0) + H.top(0)) / 2, H.z(0)); uv.push(0, 0.5);
    for (const sd of [1, -1]) for (let j = 0; j <= M; j++) { const [x, y] = H.side(0, j / M * u1); pos.push(sd * x, y, H.z(0)); uv.push(sd * x / 2.2, y / 2.2); }
    for (let k = 0; k < 2; k++) for (let j = 0; j < M; j++) { const a = c + 1 + k * (M + 1) + j; idx.push(c, a, a + 1); }
    const t0 = c + 1 + M, t1 = c + 1 + M + 1 + M; idx.push(c, t0, t1); // (across the top, gunwale to gunwale)
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// A deck from s0 to s1 at height y, reaching the planking on both sides (boards run fore and aft)
export function deckGeo(H, s0, s1, y, N = 14) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const s = lerp(s0, s1, i / N), b = H.breadthAt(s, y);
    pos.push(-b, y, H.z(s), b, y, H.z(s));
    uv.push(H.z(s) / 2.4, -b / 1.6, H.z(s) / 2.4, b / 1.6);
    if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// A square timber run along the hull's side at `u` up the girth (a wale, or the rail on the gunwale)
export function strakeGeo(H, u, r, s0 = 0, s1 = 1, N = 36) {
  const pos = [], idx = [];
  for (const sd of [1, -1]) {
    const base = pos.length / 3;
    for (let i = 0; i <= N; i++) {
      const s = lerp(s0, s1, i / N), [x, y] = H.side(s, u), z = H.z(s);
      const o = Math.max(0, x - r * 0.3);
      pos.push(sd * o, y - r, z, sd * (o + r * 1.3), y - r, z, sd * (o + r * 1.3), y + r, z, sd * o, y + r, z);
    }
    for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) {
      const a = base + i * 4 + k, b = base + i * 4 + ((k + 1) % 4), c = a + 4, d = b + 4;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------- spars, sails and small parts ----------
export function part(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
export const box = (p, mat, w, h, d, x, y, z) => part(p, new THREE.BoxGeometry(w, h, d), mat, x, y, z);
// a round timber or a rope from a to b ([x, y, z])
export function spar(parent, mat, a, b, r0, r1 = r0, sides = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const m = part(parent, new THREE.CylinderGeometry(r1, r0, A.distanceTo(B), sides), mat);
  m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
  return m;
}
// A sail: four corners (head left, head right, foot left, foot right; a triangle if two are the
// same), bellied out by `belly` metres. It hangs from its head: furling scales it up to its yard.
function sailGeo(c, belly, nx = 8, ny = 8) {
  const pos = [], uv = [], idx = [];
  const P = c.map((p) => new THREE.Vector3(...p));
  const n = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[0])).normalize();
  const w = P[0].distanceTo(P[1]) || P[2].distanceTo(P[3]), h = P[0].distanceTo(P[2]);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const u = i / nx, v = j / ny;
    const p = P[0].clone().lerp(P[1], u).lerp(P[2].clone().lerp(P[3], u), v);
    p.addScaledVector(n, Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.9 + 0.15) * belly);
    pos.push(p.x, p.y, p.z); uv.push(u * w / 1.4, v * h / 1.4);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// A mast with a yard and a square sail that swings to the wind. `rig` collects what moves.
function squareMast(root, rig, M, { z, foot, h, r, yards, cloth = M.sail, nest = 0 }) {
  spar(root, M.spar, [0, foot, z], [0, foot + h, z], r, r * 0.55, 10);
  if (nest) { part(root, new THREE.CylinderGeometry(r * 3.4, r * 2.6, 0.9, 12, 1, true), M.oak, 0, foot + nest, z); part(root, new THREE.CylinderGeometry(r * 2.6, r * 2.6, 0.08, 12), M.deck, 0, foot + nest - 0.42, z); }
  for (const [y, w, drop] of yards) {
    // (the yard and its sail turn about the mast)
    const g = new THREE.Group();
    g.position.set(0, foot + y, z); g.userData.moves = true;
    root.add(g);
    spar(g, M.spar, [-w / 2, 0, r * 1.2], [w / 2, 0, r * 1.2], r * 0.42, r * 0.42, 8);
    const sail = new THREE.Group(); sail.position.set(0, -r * 0.3, r * 1.2); sail.userData.moves = true;
    g.add(sail);
    part(sail, sailGeo([[-w / 2, 0, 0], [w / 2, 0, 0], [-w * 0.46, -drop, 0], [w * 0.46, -drop, 0]], -w * 0.16), cloth);
    rig.yards.push(g); rig.sails.push(sail);
  }
  return foot + h * 0.86; // (where its shrouds and stays are made fast)
}
function shrouds(root, M, H, s, top, n = 3, spread = 0.035) {
  for (const sd of [1, -1]) for (let i = 0; i < n; i++) {
    const ss = s - spread * (i - (n - 1) / 2) - spread, [x, y] = H.side(clamp01(ss), 1);
    spar(root, M.rope, [sd * x, y, H.z(ss)], [0, top, H.z(s)], 0.025, 0.025, 4);
  }
}
function lantern(root, M, x, y, z, k = 1) {
  spar(root, M.iron, [x, y, z], [x, y + 0.9 * k, z], 0.04 * k, 0.04 * k, 5);
  part(root, new THREE.CylinderGeometry(0.16 * k, 0.2 * k, 0.42 * k, 6), M.glass, x, y + 1.1 * k, z);
  part(root, new THREE.ConeGeometry(0.24 * k, 0.2 * k, 6), M.iron, x, y + 1.42 * k, z);
}
function pennant(root, rig, M, y, z, len, mat) {
  const g = new THREE.Group(); g.position.set(0, y, z); g.userData.moves = true;
  root.add(g);
  part(g, sailGeo([[0, 0, 0], [0, 0, -len], [0, -len * 0.3, 0], [0, -len * 0.15, -len]], len * 0.06, 6, 2), mat);
  rig.flags.push(g);
}
function rudder(root, rig, M, H, depth, w) {
  const g = new THREE.Group(); g.position.set(0, 0, H.z(0) - 0.02); g.userData.moves = true;
  root.add(g);
  box(g, M.oak, 0.09 + w * 0.02, depth + H.top(0) * 0.7, w, 0, (H.top(0) * 0.7 - depth) / 2, -w / 2);
  rig.rudder = g;
  return g;
}

// ---------- the four boats ----------
// Each gives a group with its bow towards +z and its waterline at y = 0. userData.boat holds what
// the sailing needs: where the helm is, what moves, how far back the camera should sit.
const BUILD = {
  // the luxury ships (yachts.js): modern hulls, decks one above another, rooms to walk through
  pearl: (root, rig) => buildYacht('pearl', root, rig),
  sapphire: (root, rig) => buildYacht('sapphire', root, rig),
  sovereign: (root, rig) => buildYacht('sovereign', root, rig),
  rowboat(root, rig, M) {
    const B = BOATS.rowboat;
    const H = hullShape({ len: B.len, beam: B.beam, draft: B.draft, sheer: [[0, 0.5], [0.5, 0.42], [1, 0.66]], transom: 0.62, entry: 0.5 });
    part(root, plankingGeo(H, 0, 1, 24, 6), M.oak);
    part(root, strakeGeo(H, 1, 0.03, 0, 0.985, 24), M.pine);
    part(root, deckGeo(H, 0.03, 0.94, 0.1, 10), M.deck); // the bottom boards (above the waterline, so the sea stays out)
    const thwart = (s, w = 0.26) => box(root, M.pine, H.breadthAt(s, 0.32) * 2, 0.04, w, 0, 0.32, H.z(s));
    thwart(0.14, 0.4); thwart(0.5); thwart(0.8, 0.22);
    // six ribs showing inside
    for (let i = 1; i <= 6; i++) { const s = 0.1 + i * 0.12; for (const sd of [1, -1]) spar(root, M.pine, [sd * H.breadthAt(s, 0.12), 0.12, H.z(s)], [sd * (H.side(s, 1)[0] - 0.02), H.top(s) - 0.02, H.z(s)], 0.018, 0.018, 4); }
    // the oars, each in its rowlock
    for (const sd of [1, -1]) {
      const x = H.side(0.47, 1)[0];
      spar(root, M.iron, [sd * x, H.top(0.47), H.z(0.47)], [sd * x, H.top(0.47) + 0.1, H.z(0.47)], 0.02, 0.02, 5);
      const oar = new THREE.Group(); oar.position.set(sd * x, H.top(0.47) + 0.08, H.z(0.47)); oar.userData.moves = true;
      root.add(oar);
      spar(oar, M.spar, [-sd * 0.62, 0, 0], [sd * 1.75, 0, 0], 0.024, 0.02, 6);
      box(oar, M.spar, 0.6, 0.02, 0.15, sd * 2.0, 0, 0);
      rig.oars.push({ g: oar, sd });
    }
    // a coil of rope in the bow and a little anchor
    part(root, new THREE.TorusGeometry(0.16, 0.035, 5, 12), M.rope, 0, 0.15, H.z(0.9)).rotation.x = Math.PI / 2;
    return { H, helm: [0, 0.34, H.z(0.5)], sit: true, astern: true, cam: 1.5, eye: 0.3 };
  },

  sailboat(root, rig, M) {
    const B = BOATS.sailboat;
    const H = hullShape({ len: B.len, beam: B.beam, draft: B.draft, sheer: [[0, 0.95], [0.45, 0.8], [1, 1.3]], transom: 0.55, entry: 0.48 });
    part(root, plankingGeo(H, 0, 0.5, 30, 4), M.tar);
    part(root, plankingGeo(H, 0.5, 1, 30, 4), M.oak);
    part(root, strakeGeo(H, 0.86, 0.035, 0, 0.99, 30), M.blue);
    part(root, strakeGeo(H, 1, 0.04, 0, 0.99, 30), M.pine);
    part(root, deckGeo(H, 0.03, 0.6, 0.22, 8), M.deck);            // the cockpit's floor
    part(root, deckGeo(H, 0.6, 0.975, 0.74, 8), M.deck);           // the foredeck
    box(root, M.oak, H.breadthAt(0.6, 0.6) * 2, 0.56, 0.06, 0, 0.48, H.z(0.6)); // its bulkhead, with a hatch
    box(root, M.pine, 0.6, 0.5, 0.03, 0, 0.47, H.z(0.6) - 0.04);
    for (const sd of [1, -1]) box(root, M.pine, 0.42, 0.05, B.len * 0.36, sd * (H.breadthAt(0.3, 0.5) - 0.24), 0.52, H.z(0.33)); // side benches
    box(root, M.pine, H.breadthAt(0.07, 0.52) * 2, 0.05, 0.5, 0, 0.52, H.z(0.07));
    // the mast, its stays and shrouds
    const mz = H.z(0.62), top = 10.2;
    spar(root, M.spar, [0, 0.74, mz], [0, top, mz], 0.11, 0.06, 10);
    shrouds(root, M, H, 0.62, top * 0.9, 2, 0.05);
    spar(root, M.rope, [0, top * 0.94, mz], [0, H.top(1) + 0.05, H.z(1)], 0.02, 0.02, 4);
    spar(root, M.rope, [0, top * 0.94, mz], [0, H.top(0), H.z(0)], 0.02, 0.02, 4);
    // the boom and mainsail, swinging to the wind; a jib on the forestay
    const boom = new THREE.Group(); boom.position.set(0, 1.75, mz); boom.userData.moves = true;
    root.add(boom);
    spar(boom, M.spar, [0, 0, -0.1], [0, 0, -4.6], 0.07, 0.05, 8);
    const main = new THREE.Group(); main.userData.moves = true; boom.add(main);
    main.position.set(0, top * 0.92 - 1.75, 0);
    part(main, sailGeo([[0, 0, -0.12], [0, 0, -0.13], [0, -(top * 0.92 - 1.75) + 0.1, -0.12], [0, -(top * 0.92 - 1.75) + 0.1, -4.4]], 0.55), M.sail);
    rig.booms.push(boom); rig.sails.push(main);
    const jib = new THREE.Group(); jib.position.set(0, top * 0.88, mz + 0.25); jib.userData.moves = true;
    root.add(jib);
    const fz = H.z(1) - mz - 0.3;
    part(jib, sailGeo([[0, 0, 0], [0, 0, 0.01], [0, -(top * 0.88 - 1.2), 0.2], [0, -(top * 0.88 - H.top(1) - 0.15), fz]], 0.3), M.sail);
    rig.sails.push(jib); rig.jibs.push(jib);
    pennant(root, rig, M, top + 0.05, mz, 0.9, M.sailRed);
    // the rudder and its tiller
    const r = rudder(root, rig, M, H, 0.75, 0.6);
    spar(r, M.spar, [0, H.top(0) + 0.12, -0.1], [0, 1.02, 1.5], 0.035, 0.03, 6);
    box(root, M.iron, 0.3, 0.08, 0.5, 0, 0.8, H.z(0.93)); // an anchor lashed on the foredeck
    return { H, helm: [0.42, 0.22, H.z(0.13)], cam: 4, eye: 1.2, deck: { floors: [[0.03, 0.6, 0.22], [0.6, 0.975, 0.74]], stairs: [], posts: [[0, mz, 0.11]] } };
  },

  cog(root, rig, M) {
    const B = BOATS.cog;
    const sheer = [[0, 4.5], [0.24, 4.3], [0.29, 2.75], [0.78, 2.55], [0.83, 3.7], [1, 4.2]];
    const H = hullShape({ len: B.len, beam: B.beam, draft: B.draft, sheer, transom: 0.66, entry: 0.4, run: 0.28 });
    part(root, plankingGeo(H, 0, 0.42, 36, 4), M.tar);
    part(root, plankingGeo(H, 0.42, 1, 36, 6), M.oak);
    for (const u of [0.5, 0.64]) part(root, strakeGeo(H, u, 0.06), M.tar);
    part(root, strakeGeo(H, 0.9, 0.06, 0, 0.27), M.red);
    part(root, strakeGeo(H, 0.9, 0.06, 0.82, 0.99), M.red);
    part(root, strakeGeo(H, 1, 0.07, 0, 0.99), M.pine);
    const aft = 3.25, main = 1.55, fore = 2.75;
    part(root, deckGeo(H, 0.005, 0.27, aft, 8), M.deck);
    part(root, deckGeo(H, 0.27, 0.82, main, 14), M.deck);
    part(root, deckGeo(H, 0.82, 0.975, fore, 6), M.deck);
    // the fronts of the two castles, each with a door, and steps up to them
    const stairs = [];
    const front = (s, y0, y1, face) => {
      const w = H.breadthAt(s, y1) * 2;
      stairs.push({ x: w * 0.26, w: 1, s, face, y0, y1, d0: 0.2, d1: 1.76 });
      box(root, M.oak, w, y1 - y0, 0.12, 0, (y0 + y1) / 2, H.z(s));
      box(root, M.tar, 0.9, Math.min(1.5, y1 - y0 - 0.1), 0.05, -w * 0.2, y0 + Math.min(1.5, y1 - y0 - 0.1) / 2, H.z(s) + face * 0.08);
      for (let i = 0; i < 5; i++) box(root, M.pine, 1, 0.06, 0.26, w * 0.26, y0 + (i + 1) * (y1 - y0) / 6, H.z(s) + face * (0.2 + (5 - i) * 0.26));
    };
    front(0.27, main, aft, 1); front(0.82, main, fore, -1);
    // a hatch amidships, barrels and a coil of rope
    box(root, M.pine, 2.2, 0.22, 2.6, 0, main + 0.11, H.z(0.6));
    const barrels = [[-1.9, 0.36], [-1.4, 0.4], [1.8, 0.7]];
    for (const [x, s] of barrels) part(root, new THREE.CylinderGeometry(0.34, 0.3, 0.9, 10), M.oak, x, main + 0.45, H.z(s));
    part(root, new THREE.TorusGeometry(0.4, 0.08, 5, 14), M.rope, 1.6, main + 0.08, H.z(0.42)).rotation.x = Math.PI / 2;
    // the mast and its great square sail
    const top = squareMast(root, rig, M, { z: H.z(0.53), foot: main, h: 17.5, r: 0.26, yards: [[13.4, 11.5, 9.6]], cloth: M.sail, nest: 14.8 });
    shrouds(root, M, H, 0.53, top, 4, 0.03);
    spar(root, M.rope, [0, top, H.z(0.53)], [0, H.top(1), H.z(1)], 0.035, 0.035, 4);
    spar(root, M.rope, [0, top, H.z(0.53)], [0, H.top(0), H.z(0.02)], 0.035, 0.035, 4);
    pennant(root, rig, M, main + 17.6, H.z(0.53), 1.8, M.sailRed);
    // the rudder, the tiller coming in over the stern, and a lantern
    const r = rudder(root, rig, M, H, 1.5, 1.1);
    spar(r, M.spar, [0, aft + 0.95, -0.1], [0, aft + 1.0, 2.6], 0.06, 0.05, 6);
    lantern(root, M, 0, H.top(0), H.z(0) + 0.15);
    // an anchor at the bow
    spar(root, M.iron, [H.side(0.9, 1)[0] + 0.06, H.top(0.9) - 0.2, H.z(0.9)], [H.side(0.9, 1)[0] + 0.1, H.top(0.9) - 1.5, H.z(0.9)], 0.05, 0.05, 5);
    box(root, M.iron, 0.08, 0.1, 0.9, H.side(0.9, 1)[0] + 0.1, H.top(0.9) - 1.5, H.z(0.9));
    return { H, helm: [0, aft, H.z(0.13)], cam: 13, eye: 3, deck: { floors: [[0.005, 0.27, aft], [0.27, 0.82, main], [0.82, 0.975, fore]], stairs, posts: [[0, H.z(0.53), 0.26], ...barrels.map(([x, s]) => [x, H.z(s), 0.34])] } };
  },

  galleon(root, rig, M) {
    const B = BOATS.galleon;
    const sheer = [[0, 8.4], [0.12, 8.0], [0.16, 6.6], [0.3, 6.35], [0.34, 4.5], [0.77, 4.05], [0.81, 5.3], [0.95, 5.7], [1, 5.2]];
    const H = hullShape({ len: B.len, beam: B.beam, draft: B.draft, sheer, transom: 0.7, entry: 0.36, run: 0.26 });
    part(root, plankingGeo(H, 0, 0.36, 44, 4), M.tar);
    part(root, plankingGeo(H, 0.36, 0.62, 44, 3), M.ochre);
    part(root, plankingGeo(H, 0.62, 1, 44, 4), M.blue);
    for (const u of [0.36, 0.5, 0.62]) part(root, strakeGeo(H, u, 0.08, 0, 1, 44), M.tar);
    part(root, strakeGeo(H, 0.82, 0.06, 0, 0.99, 44), M.gold);
    part(root, strakeGeo(H, 1, 0.09, 0, 0.99, 44), M.gold);
    const poop = 7.0, quarter = 5.3, main = 3.1, fore = 4.4;
    part(root, deckGeo(H, 0.004, 0.14, poop, 6), M.deck);
    part(root, deckGeo(H, 0.14, 0.32, quarter, 8), M.deck);
    part(root, deckGeo(H, 0.32, 0.79, main, 16), M.deck);
    part(root, deckGeo(H, 0.79, 0.965, fore, 6), M.deck);
    const stairs = [];
    const front = (s, y0, y1, face, mat = M.blue) => {
      const w = H.breadthAt(s, y1) * 2;
      for (const sd of [1, -1]) stairs.push({ x: sd * w * 0.4, w: 1.1, s, face, y0, y1, d0: 0.2, d1: 2.16 });
      box(root, mat, w, y1 - y0, 0.14, 0, (y0 + y1) / 2, H.z(s));
      for (const x of [-w * 0.22, w * 0.22]) box(root, M.tar, 0.95, Math.min(1.7, y1 - y0 - 0.15), 0.05, x, y0 + Math.min(1.7, y1 - y0 - 0.15) / 2, H.z(s) + face * 0.09);
      for (const sd of [1, -1]) for (let i = 0; i < 6; i++) box(root, M.pine, 1.1, 0.07, 0.28, sd * w * 0.4, y0 + (i + 1) * (y1 - y0) / 7, H.z(s) + face * (0.2 + (6 - i) * 0.28));
      // a rail along the break of the deck above
      for (let i = 0; i <= 8; i++) spar(root, M.gold, [-w * 0.3 + i * w * 0.075, y1, H.z(s)], [-w * 0.3 + i * w * 0.075, y1 + 0.9, H.z(s)], 0.04, 0.04, 5);
      box(root, M.gold, w * 0.62, 0.08, 0.12, 0, y1 + 0.92, H.z(s));
    };
    front(0.14, quarter, poop, 1); front(0.32, main, quarter, 1); front(0.79, main, fore, -1);
    // the stern: two rows of lit windows in gilded frames, and three great lanterns
    for (const [y, n, w] of [[5.9, 5, 0.62], [7.35, 4, 0.56]]) {
      const half = H.breadthAt(0, y) * 0.78;
      box(root, M.gold, half * 2 + 0.3, 0.86, 0.05, 0, y, H.z(0) - 0.03);
      for (let i = 0; i < n; i++) box(root, M.glass, w, 0.6, 0.06, -half + (i + 0.5) * (half * 2 / n), y, H.z(0) - 0.05);
    }
    for (const x of [-2.2, 0, 2.2]) lantern(root, M, x, H.top(0) + (x ? 0 : 0.1), H.z(0) + 0.12, x ? 1.1 : 1.5);
    // hatches, a ship's boat on the main deck, barrels
    box(root, M.pine, 2.8, 0.25, 3.2, 0, main + 0.12, H.z(0.42));
    box(root, M.pine, 2.4, 0.25, 2.4, 0, main + 0.12, H.z(0.66));
    const barrels = [[-3, 0.36], [-2.4, 0.39], [3, 0.72], [2.9, 0.37]];
    for (const [x, s] of barrels) part(root, new THREE.CylinderGeometry(0.38, 0.33, 1, 10), M.oak, x, main + 0.5, H.z(s));
    // three masts: fore and main with a course and a topsail each, the mizzen with a lateen
    const fm = squareMast(root, rig, M, { z: H.z(0.72), foot: main, h: 25, r: 0.34, yards: [[12.5, 14, 8.2], [21, 10, 7.2]], nest: 13.4 });
    const mm = squareMast(root, rig, M, { z: H.z(0.5), foot: main, h: 30, r: 0.4, yards: [[14.5, 17, 10], [24.5, 12, 8.6]], nest: 15.6 });
    shrouds(root, M, H, 0.72, fm, 4, 0.02); shrouds(root, M, H, 0.5, mm, 5, 0.02);
    const mzz = H.z(0.22), mzTop = quarter + 17;
    spar(root, M.spar, [0, quarter, mzz], [0, mzTop, mzz], 0.26, 0.14, 10);
    shrouds(root, M, H, 0.22, mzTop * 0.9, 3, 0.02);
    const lat = new THREE.Group(); lat.position.set(0, quarter + 11, mzz); lat.userData.moves = true;
    root.add(lat);
    spar(lat, M.spar, [0.3, 4.6, -6.2], [0.3, -4.2, 5], 0.11, 0.09, 8);
    const ls = new THREE.Group(); ls.userData.moves = true; lat.add(ls);
    part(ls, sailGeo([[0.3, 4.5, -6.1], [0.3, 4.49, -6.1], [0.3, -7.4, -5.6], [0.3, -4.1, 4.9]], 0.7), M.sail);
    rig.booms.push(lat); rig.lateen = ls;
    // the bowsprit, and stays from mast to mast
    const bz = H.z(1), by = H.top(1);
    spar(root, M.spar, [0, by - 0.6, bz - 2.5], [0, by + 3.4, bz + 7.5], 0.26, 0.14, 8);
    spar(root, M.rope, [0, fm, H.z(0.72)], [0, by + 3.2, bz + 7], 0.04, 0.04, 4);
    spar(root, M.rope, [0, mm, H.z(0.5)], [0, main + 13, H.z(0.72)], 0.04, 0.04, 4);
    spar(root, M.rope, [0, mzTop * 0.95, mzz], [0, main + 15, H.z(0.5)], 0.04, 0.04, 4);
    pennant(root, rig, M, main + 30.1, H.z(0.5), 3.2, M.sailRed);
    pennant(root, rig, M, main + 25.1, H.z(0.72), 2, M.sailRed);
    // the wheel on the quarterdeck
    const wheel = new THREE.Group(); wheel.position.set(0, quarter + 1.05, H.z(0.27)); wheel.userData.moves = true;
    root.add(wheel);
    part(wheel, new THREE.TorusGeometry(0.55, 0.045, 6, 20), M.oak);
    for (let i = 0; i < 4; i++) spar(wheel, M.oak, [Math.cos(i * Math.PI / 4) * 0.72, Math.sin(i * Math.PI / 4) * 0.72, 0], [-Math.cos(i * Math.PI / 4) * 0.72, -Math.sin(i * Math.PI / 4) * 0.72, 0], 0.028, 0.028, 5);
    rig.wheel = wheel;
    box(root, M.oak, 0.36, 1.05, 0.3, 0, quarter + 0.52, H.z(0.27) + 0.22);
    rudder(root, rig, M, H, 2.6, 1.7);
    // anchors at the bows
    for (const sd of [1, -1]) {
      const x = sd * (H.side(0.88, 1)[0] + 0.1);
      spar(root, M.iron, [x, H.top(0.88) - 0.4, H.z(0.88)], [x, H.top(0.88) - 2.6, H.z(0.88)], 0.07, 0.07, 5);
      box(root, M.iron, 0.1, 0.14, 1.4, x, H.top(0.88) - 2.6, H.z(0.88));
    }
    return { H, helm: [0, quarter, H.z(0.27) - 0.75], cam: 26, eye: 5, deck: {
      floors: [[0.004, 0.14, poop], [0.14, 0.32, quarter], [0.32, 0.79, main], [0.79, 0.965, fore]], stairs,
      posts: [[0, H.z(0.72), 0.34], [0, H.z(0.5), 0.4], [0, mzz, 0.26], [0, H.z(0.27) + 0.22, 0.3], ...barrels.map(([x, s]) => [x, H.z(s), 0.38])] } };
  },
};

// A hull half built on the stocks of a shipyard: keel, frames and the first planks (harbour.js)
export function buildFrame() {
  const M = mats(), g = new THREE.Group();
  const H = hullShape({ len: 12, beam: 3.8, draft: 0.9, sheer: [[0, 1.5], [0.5, 1.3], [1, 1.9]], transom: 0.5 });
  spar(g, M.oak, [0, -0.95, H.z(0.02)], [0, -0.95, H.z(0.9)], 0.14, 0.14, 4);
  spar(g, M.oak, [0, -0.95, H.z(0.9)], [0, H.top(1), H.z(1)], 0.13, 0.1, 4);
  for (let i = 0; i <= 11; i++) {
    const s = 0.03 + i * 0.082;
    for (const sd of [1, -1]) for (let j = 0; j < 5; j++) { const [x0, y0] = H.side(s, j / 5), [x1, y1] = H.side(s, (j + 1) / 5); spar(g, M.pine, [sd * x0, y0, H.z(s)], [sd * x1, y1, H.z(s)], 0.06, 0.06, 4); }
  }
  part(g, plankingGeo(H, 0, 0.34, 20, 3), M.oak);
  part(g, strakeGeo(H, 1, 0.05, 0, 0.99, 20), M.pine);
  // the stocks she stands on, and the props that hold her upright
  for (const s of [0.15, 0.4, 0.65, 0.88]) { box(g, M.tar, 2.2, 0.3, 0.3, 0, -1.2, H.z(s)); for (const sd of [1, -1]) spar(g, M.pine, [sd * 2.6, -1.3, H.z(s)], [sd * H.side(s, 0.7)[0], H.side(s, 0.7)[1], H.z(s)], 0.06, 0.06, 4); }
  g.userData.keel = -1.35; // (how far below her waterline the ground she stands on is)
  return g;
}

// One boat, built and joined into a few meshes (what moves stays its own)
export function buildBoat(id) {
  const root = new THREE.Group();
  root.rotation.order = 'YXZ';
  const rig = { yards: [], sails: [], booms: [], jibs: [], oars: [], flags: [], rudder: null, wheel: null, lateen: null };
  const info = BUILD[id](root, rig, mats());
  // (her sails and yards swing about: the camera is never stopped by them, they turn see-through instead)
  for (const g of [...rig.yards, ...rig.booms, ...rig.jibs, ...rig.sails, ...rig.flags, rig.lateen]) if (g) g.userData.noCam = true;
  mergeStill(root);
  root.userData.boat = { id, rig, ...info, helm: new THREE.Vector3(...info.helm), set: -1 };
  setSails(root, 0);
  return root;
}
// How much sail she carries (0 furled to her yards, 1 all drawing)
function setSails(root, k) {
  const b = root.userData.boat;
  if (Math.abs(b.set - k) < 0.004) return;
  b.set = k;
  for (const s of b.rig.sails) s.scale.y = 0.07 + 0.93 * k;
  if (b.rig.lateen) b.rig.lateen.visible = k > 0.05; // (a lateen is brailed up to its yard)
}
// Everything about a boat that moves by itself: her sails swing to the wind and fill, the flags
// stream, the rudder (or wheel) answers the helm, the oars pull. `st`: { wind (the way it blows
// to, as an angle in the world), heading, speed, rudder (-1…1), sail (0…1), row (how hard, 0…1) }
function trim(root, t, dt, st) {
  const b = root.userData.boat, rig = b.rig;
  setSails(root, b.set + (st.sail - Math.max(0, b.set)) * Math.min(1, dt * 0.9));
  const off = Math.atan2(Math.sin(st.wind - st.heading), Math.cos(st.wind - st.heading)); // where the wind goes, from her bow
  // a square yard sets across the wind, as far round as the shrouds let it
  const brace = THREE.MathUtils.clamp(Math.sin(off) * 0.75, -0.62, 0.62);
  for (const y of rig.yards) y.rotation.y += (brace - y.rotation.y) * Math.min(1, dt * 0.8);
  // a boom swings off to leeward
  const lee = THREE.MathUtils.clamp(-Math.sin(off) * 1.1, -1.25, 1.25) || 0.1;
  for (const m of rig.booms) m.rotation.y += (lee * (m === rig.booms[0] && rig.lateen ? 0.4 : 1) - m.rotation.y) * Math.min(1, dt * 0.9);
  for (const j of rig.jibs) j.rotation.y += (lee * 0.5 - j.rotation.y) * Math.min(1, dt * 0.9);
  for (const f of rig.flags) f.rotation.y = off + Math.PI + Math.sin(t * 5 + f.position.y) * 0.12;
  if (rig.rudder) rig.rudder.rotation.y += (st.rudder * 0.5 - rig.rudder.rotation.y) * Math.min(1, dt * 4);
  if (rig.wheel) rig.wheel.rotation.z += st.rudder * dt * 2.2;
  // the oars: out of the water forward, dip, pull back
  const ph = (b.stroke = (b.stroke || 0) + dt * (1.6 + st.row * 3.4) * (st.row > 0.02 ? 1 : 0));
  for (const o of rig.oars) {
    o.g.rotation.y = o.sd * Math.sin(ph) * 0.55 * (st.row > 0.02 ? 1 : 0);
    o.g.rotation.z = -o.sd * (0.2 + (st.row > 0.02 ? Math.max(0, Math.cos(ph)) * 0.22 : -0.12));
  }
  return ph;
}

// ---------- sailing ----------
const BOARD_REACH = 3;           // how near her side you stand to step aboard
const SWELL = { rowboat: [0.03, 0.03, 0.02], sailboat: [0.07, 0.05, 0.03], cog: [0.12, 0.035, 0.022], galleon: [0.15, 0.025, 0.016], ...YACHT_SWELL }; // heave (m), roll and pitch (radians)
const WAY = { rowboat: 1.1, sailboat: 0.5, cog: 0.3, galleon: 0.22, ...YACHT_WAY }; // how quickly she gathers and loses way (1/s)
const FOAM = 36;                 // patches of foam in her wake

export function createSailing({ scene, game, say, getPos, standAt, pierAt, canBoard }) {
  let boat = null;    // { id, hire, x, z, h, v, yaw, root, spec, info, wetSaid }
  let aboard = false;
  let steering = false; // at her helm (or her oars), not walking about her deck
  const helmAt = new THREE.Vector3();
  const dp = new THREE.Vector3(); // where you stand on her deck, in her own measure (bow +z, waterline y 0)
  let lastH = 0;                  // her heading when you last turned with her
  let said = 0, saveT = 0, checkT = 0;
  const sea = {}, sea2 = {};
  const key = (id) => keyName(codeFor(id));

  // the wake: flat patches of foam left astern, fading as they spread
  const foamGeo = new THREE.BufferGeometry();
  const fPos = new Float32Array(FOAM * 12), fCol = new Float32Array(FOAM * 16), fIdx = [];
  for (let i = 0; i < FOAM; i++) fIdx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
  foamGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  foamGeo.setAttribute('color', new THREE.BufferAttribute(fCol, 4));
  foamGeo.setIndex(fIdx);
  const foam = new THREE.Mesh(foamGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: true }));
  foam.frustumCulled = false; foam.visible = false; foam.renderOrder = 2;
  scene.add(foam);
  const puffs = []; // { x, z, y, age, life, r, a }
  let puffT = 0;
  function drawFoam() {
    for (let i = 0; i < FOAM; i++) {
      const p = puffs[i], o = i * 12, c = i * 16;
      const r = p ? p.r * (1 + p.age / p.life * 2.2) : 0, a = p ? p.a * (1 - p.age / p.life) ** 1.5 : 0;
      for (let k = 0; k < 4; k++) {
        fPos[o + k * 3] = (p?.x || 0) + (k % 2 ? r : -r); fPos[o + k * 3 + 1] = (p?.y || 0) + 0.04; fPos[o + k * 3 + 2] = (p?.z || 0) + (k < 2 ? -r : r);
        fCol[c + k * 4] = fCol[c + k * 4 + 1] = fCol[c + k * 4 + 2] = 0.93; fCol[c + k * 4 + 3] = a;
      }
    }
    foamGeo.attributes.position.needsUpdate = foamGeo.attributes.color.needsUpdate = true;
  }

  const windTo = () => Math.atan2(WIND.uWindDir.value.x, WIND.uWindDir.value.y); // the way the wind blows to, as a heading
  const compass = (h) => ['south', 'south-west', 'west', 'north-west', 'north', 'north-east', 'east', 'south-east'][((Math.round(h / (Math.PI / 4)) % 8) + 8) % 8];
  const tell = (text, kind = 'note', gap = 4) => { const n = performance.now(); if (n - said > gap * 1000) { said = n; say(text, kind); } };

  function remember() {
    game.character.boat = boat ? cleanBoatOut(boat) : null;
    game.touch('bag');
  }
  function drop() {
    if (!boat) return;
    scene.remove(boat.root);
    boat.root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    for (const c of new Set(boat.cloth.map((c) => c.m.material))) c.dispose();
    boat = null; aboard = false;
    puffs.length = 0; foam.visible = false;
  }
  // put a boat on the water at (x, z): yours, or a hired one (`hire`: when it is due back)
  function launch(id, x, z, h, hire = 0) {
    drop();
    const root = buildBoat(id);
    scene.add(root);
    boat = { id, hire, x, z, h, v: 0, yaw: 0, root, spec: BOATS[id], info: root.userData.boat, cloth: [] };
    // her sails get cloth of their own, to turn see-through when the camera looks through them (clearView)
    const own = new Map();
    for (const g of [...boat.info.rig.sails, boat.info.rig.lateen]) g?.traverse((m) => {
      if (!m.isMesh) return;
      if (!own.has(m.material)) own.set(m.material, m.material.clone());
      m.material = own.get(m.material);
      boat.cloth.push({ m, k: 1 });
    });
    place(0, 0);
    remember();
    return boat;
  }
  // set her on the water where she is: riding the swell, heeling and pitching
  function place(t, dt, heel = 0, trimBy = 0) {
    const [heave, roll, pitch] = SWELL[boat.id];
    seaAt(boat.x, boat.z, sea);
    const open = 0.6 + 0.4 * Math.min(1, sea.open / 2500); // a bigger swell out at sea
    boat.root.position.set(boat.x, sea.water + Math.sin(t * 0.8 + boat.x * 0.03) * heave * open, boat.z);
    boat.root.rotation.set(Math.sin(t * 0.63 + boat.z * 0.02) * pitch * open + trimBy, boat.h, Math.sin(t * 0.9 + 1.3) * roll * open + heel);
    boat.root.updateMatrixWorld(true);
  }
  // where a point of her deck (in her own measure) is in the world
  const deckPoint = (v, out) => out.copy(v).applyMatrix4(boat.root.matrixWorld);
  // a point of the world on her plan: metres across her and along her (+ towards the bow)
  function onPlan(x, z) {
    const dx = x - boat.x, dz = z - boat.z, s = Math.sin(boat.h), c = Math.cos(boat.h);
    return { across: dx * c - dz * s, along: dx * s + dz * c };
  }
  function nearBoat(reach = BOARD_REACH) {
    if (!boat) return false;
    const p = getPos(), q = onPlan(p.x, p.z);
    return Math.abs(q.across) < boat.spec.beam / 2 + reach && Math.abs(q.along) < boat.spec.len / 2 + reach;
  }

  // ---------- her deck: walked on like ground that moves with her ----------
  // How high her deck is at (x, z) of her own measure, or null where nobody can stand: over the side,
  // against a mast or a barrel. Her stairs are slopes up from one deck to the next.
  // A luxury ship has decks one above another: of the floors under (x, z) the one nearest the height
  // you are at (`y`) is yours, her walls and furniture (`blocks`: boxes [x0, x1, z0, z1, y0, y1])
  // stop you on their own deck only, and a stair only counts from the decks it joins.
  function deckAt(x, z, y = dp.y) {
    const d = boat.info.deck, H = boat.info.H;
    if (!d) return null;
    for (const st of d.stairs) {
      if (y < st.y0 - 0.7 || y > st.y1 + 0.7) continue;
      const k = (z - H.z(st.s)) * st.face;
      if (Math.abs(x - st.x) < st.w / 2 && k > 0 && k < st.d1) return st.y0 + (st.y1 - st.y0) * clamp01((st.d1 - k) / (st.d1 - st.d0));
    }
    const s = z / H.len + 0.5;
    let at = null;
    for (const f of d.floors) {
      if (s < f[0] || s > f[1] || Math.abs(x) > (f[3] ?? H.breadthAt(s, f[2]) - 0.4)) continue;
      if (at === null || Math.abs(f[2] - y) < Math.abs(at - y)) at = f[2];
    }
    if (at === null) return null;
    for (const [px, pz, r, y0 = -1e9, y1 = 1e9] of d.posts) if (at > y0 - 0.1 && at < y1 && (x - px) ** 2 + (z - pz) ** 2 < (r + 0.3) ** 2) return null;
    if (d.blocks) for (const b of d.blocks) if (at > b[4] - 0.1 && at < b[5] && x > b[0] - 0.3 && x < b[1] + 0.3 && z > b[2] - 0.3 && z < b[3] + 0.3) return null;
    return at;
  }
  // a step across her deck (dx, dz in the world): sliding along the rail or a mast, never off her,
  // and up or down only a stair's step at a time (the breaks between her decks are walls)
  function deckStep(dx, dz) {
    const s = Math.sin(boat.h), c = Math.cos(boat.h);
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    const to = (x, z) => { const y = deckAt(x, z); if (y === null || Math.abs(y - dp.y) > 0.6) return false; dp.set(x, y, z); return true; };
    return to(dp.x + lx, dp.z + lz) || to(dp.x + lx, dp.z) || to(dp.x, dp.z + lz);
  }
  // where on her deck to stand, coming aboard from (x, z): on her deck beside you
  function deckFrom(x, z) {
    const q = onPlan(x, z), B = boat.spec;
    dp.y = boat.info.board ?? 1e9; // (onto her main deck, never a deck above or below it)
    for (let i = 0; i <= 12; i++) {
      const lz = THREE.MathUtils.clamp(q.along, -B.len * 0.4, B.len * 0.4) * (1 - i / 12);
      for (let j = 0; j < 6; j++) {
        const lx = Math.sign(q.across || 1) * Math.max(0, B.beam / 2 - 0.6 - j * 0.5), y = deckAt(lx, lz);
        if (y !== null) return dp.set(lx, y, lz);
      }
    }
    return dp.copy(boat.info.helm);
  }
  const wheel = () => (boat.id === 'rowboat' ? 'oars' : boat.spec.engine ? 'helm' : boat.info.rig.wheel ? 'wheel' : 'tiller');

  function board() {
    const why = canBoard();
    if (why) { say(why, 'note'); return false; }
    aboard = true;
    boat.v = 0; boat.yaw = 0; lastH = boat.h;
    const B = boat.spec, p = getPos();
    // a Rowboat: you sit straight down at her oars. A boat with a deck: you step onto it
    steering = !boat.info.deck;
    if (steering) dp.copy(boat.info.helm); else deckFrom(p.x, p.z);
    say(steering
      ? `You sit down at the oars of the ${B.name}, your back to the bow as rowers do. Forward rows, Run rows hard, back backs the oars; left and right turn her. ${key('interact')} gets you out`
      : `You step aboard the ${B.name}. Walk about her deck as you like; to sail her, go to the ${wheel()} ${B.engine ? 'on her bridge, up the stairs' : 'at her stern'} and press ${key('interact')}`, 'exp');
    return true;
  }
  // take her helm (you walk to it), or let it go and walk about her deck again
  function takeHelm() {
    if (!aboard || steering) return;
    steering = true; dp.copy(boat.info.helm); lastH = boat.h;
    const w = compass(windTo() + Math.PI);
    if (boat.spec.engine) { say(`You take the helm of the ${boat.spec.name}. Forward opens the throttle, Run gives her full power, back slows her and goes astern; left and right steer. Her engines don't care about the wind. Out on the open sea, away from land, she flies along. ${key('interact')} lets go of the helm`, 'exp'); return; }
    say(`You take the ${wheel()} of the ${boat.spec.name}. Forward sets the sail, Run sets every sail, back slows her; left and right put the rudder over. The wind is from the ${w}: she sails slowest straight into it. Out on the open sea, away from land, she flies along. ${key('interact')} lets go of the ${wheel()}`, 'exp');
  }
  function leaveHelm() {
    if (!aboard || !steering || !boat.info.deck) return;
    steering = false; lastH = boat.h;
    say(`You let go of the ${wheel()}. ${course ? 'The skipper sails her on' : 'She loses way, little by little'}`, 'note');
  }
  // Step off: onto the nearest dry ground or pier beside her, or over the side into the water
  function leave(quiet = false) {
    if (!aboard) return null;
    aboard = false; steering = false; course = null;
    boat.v = 0; boat.yaw = 0;
    remember();
    const B = boat.spec, s = Math.sin(boat.h), c = Math.cos(boat.h);
    // try beside her (amidships first, then towards her ends), then off her bow and stern, a step further each time
    let best = null;
    for (const d of [1, 2.4, 4]) {
      const spots = [];
      for (const along of [0, 0.25, -0.25, 0.45, -0.45]) for (const sd of [1, -1]) spots.push([sd * (B.beam / 2 + d), along * B.len]);
      spots.push([0, B.len / 2 + d], [0, -B.len / 2 - d]);
      for (const [across, along] of spots) {
        const x = boat.x + s * along + c * across, z = boat.z + c * along - s * across, y = standAt(x, z);
        if (y !== null) { best = { x, y, z }; break; }
      }
      if (best) break;
    }
    if (!quiet) say(best ? `You step off the ${B.name}. She lies here until you come back` : `You go over the side of the ${B.name} into the water. She lies here until you come back`, 'note');
    // (over the side: into the water just clear of her hull)
    return best || { x: boat.x + c * (B.beam / 2 + 0.9), y: null, z: boat.z - s * (B.beam / 2 + 0.9) };
  }

  // Aboard, every frame: fz sets the sail (or the stroke), fx the rudder, `run` everything she has
  // (from you at her helm, from the skipper, or nothing: she loses way). Out on the open sea she
  // goes many times faster than near land (seaShare). Gives where you stand on her, and her
  // heading, or null when you are no longer aboard.
  const st = { wind: 0, heading: 0, speed: 0, rudder: 0, sail: 0, row: 0 };
  function steer(dt, t, fx, fz, run, cap = Infinity) {
    if (!aboard) return null;
    const B = boat.spec, oars = boat.id === 'rowboat';
    const wind = windTo();
    const draw = oars || B.engine ? 1 : windShare(wind - boat.h) * (0.8 + 0.2 * WIND.uWind.value);
    const k = seaShare(seaAt(boat.x, boat.z, sea).open), full = Math.min(cap, lerp(B.full, B.sea, k)), cruise = Math.min(full, lerp(B.cruise, B.sea * 0.6, k));
    const want = fz > 0.05 ? (run ? full : cruise) * draw * Math.min(1, fz) : fz < -0.05 ? (boat.v > 0.4 ? 0 : -B.cruise * (oars ? 0.6 : 0.25)) : 0;
    // she gathers way slowly, and loses it faster when you take the sail off her (or back the oars);
    // coming in from the open sea she shortens sail quickly to her harbour speed
    if (boat.v > full * 1.02) boat.v += (full - boat.v) * Math.min(1, dt * 1.5);
    else boat.v += (want - boat.v) * Math.min(1, dt * WAY[boat.id] * (Math.abs(want) < Math.abs(boat.v) ? (fz < -0.05 ? 2.2 : 0.55) : 1));
    // the rudder only bites while she moves; oars can turn a boat that is standing still (and out at
    // sea, flying along, she answers it more, or she would need kilometres to come round)
    const bite = oars ? Math.max(0.55, Math.min(1, Math.abs(boat.v) / 2)) : Math.min(1, Math.abs(boat.v) / (B.cruise * 0.45));
    boat.yaw += (-fx * B.turn * (1 + 2 * k) * bite * (boat.v < -0.05 && !oars ? -1 : 1) - boat.yaw) * Math.min(1, dt * 2.2);
    boat.h += boat.yaw * dt;
    const s = Math.sin(boat.h), c = Math.cos(boat.h);
    let nx = boat.x + s * boat.v * dt, nz = boat.z + c * boat.v * dt;
    // what is ahead of her stem (or astern, going backwards): shallows, a pier, the swell of the open sea
    const dir = boat.v >= 0 ? 1 : -1, lead = (B.len * 0.46 + Math.abs(boat.v) * dt) * dir;
    seaAt(nx + s * lead, nz + c * lead, sea);
    const midDepth = seaAt(nx, nz, sea2).depth;
    let stop = null;
    if (sea.depth < B.draft + 0.05 || midDepth < B.draft + 0.05) stop = `The ${B.name} touches bottom: the water here is too shallow for her (she needs ${B.draft < 1 ? `${Math.round(B.draft * 100)} cm` : `${B.draft} m`}). Back her off`;
    else if (pierAt(nx + s * lead, nz + c * lead, B.beam * 0.3)) stop = 'She comes up against the pier';
    else if (B.shore && sea.open > B.shore && sea.open > seaAt(boat.x + s * lead, boat.z + c * lead, sea2).open) stop = `The swell out here would swamp ${aAn(B.name)}. Keep within ${B.shore / 1000} km of the shore, or take a bigger boat`;
    if (stop) { if (Math.abs(boat.v) > 0.3 || Math.abs(fz) > 0.05) tell(stop, 'note', 6); boat.v = 0; nx = boat.x; nz = boat.z; }
    boat.x = THREE.MathUtils.clamp(nx, WORLD_BOUNDS.minX + 60, WORLD_BOUNDS.maxX - 60);
    boat.z = THREE.MathUtils.clamp(nz, WORLD_BOUNDS.minZ + 60, WORLD_BOUNDS.maxZ - 60);
    // she heels out of a turn and away from the wind in her sails, and lifts her bow as she gathers way
    const press = oars || B.engine ? 0 : -Math.sin(wind - boat.h) * 0.05 * boat.info.set * Math.min(1, Math.abs(boat.v) / B.cruise + 0.3);
    place(t, dt, THREE.MathUtils.clamp(boat.yaw * Math.min(boat.v, B.full) * 0.012 + press, -0.16, 0.16), -Math.min(0.03, Math.abs(boat.v) / B.full * 0.03));
    st.wind = wind; st.heading = boat.h; st.speed = Math.min(boat.v, B.full); st.rudder = THREE.MathUtils.clamp(fx, -1, 1);
    st.sail = fz > 0.05 ? (run ? 1 : 0.6) : boat.v > 0.5 ? 0.25 : 0; st.row = oars ? Math.min(1, Math.abs(boat.v) / B.full + (Math.abs(fz) > 0.05 || Math.abs(fx) > 0.05 ? 0.25 : 0)) : 0;
    boat.stroke = trim(boat.root, t, dt, st);
    wake(dt);
    if (steering) dp.copy(boat.info.helm);
    deckPoint(dp, helmAt);
    return { x: helmAt.x, y: helmAt.y, z: helmAt.z, heading: boat.h };
  }
  // walking on her deck: a step of (dx, dz) in the world, taken in short steps; where you are then
  function walk(dx, dz) {
    const n = Math.min(40, Math.ceil(Math.hypot(dx, dz) / 0.25));
    for (let i = 0; i < n; i++) if (!deckStep(dx / n, dz / n)) break;
    deckPoint(dp, helmAt);
    return helmAt;
  }
  // how far she has turned since you last turned with her (you and the camera turn as she does)
  function turned() { const d = boat ? boat.h - lastH : 0; if (boat) lastH = boat.h; return d; }
  // The camera's line from you to it passes through one of her sails (or the camera is in it):
  // that sail turns see-through, so you are never looking at a wall of canvas
  const ray = new THREE.Ray(), sb = new THREE.Box3(), rv = new THREE.Vector3();
  function clearView(from, cam, dt) {
    if (!boat || !boat.root.visible) return;
    const len = from.distanceTo(cam);
    ray.origin.copy(from); ray.direction.copy(cam).sub(from).normalize();
    for (const c of boat.cloth) {
      if (!c.m.visible || !c.m.parent?.visible) continue;
      if (!c.m.geometry.boundingBox) c.m.geometry.computeBoundingBox();
      sb.copy(c.m.geometry.boundingBox).applyMatrix4(c.m.matrixWorld).expandByScalar(0.3);
      const hit = sb.containsPoint(cam) || (ray.intersectBox(sb, rv) && rv.distanceTo(from) < len);
      const k = c.k + ((hit ? 0.22 : 1) - c.k) * Math.min(1, dt * 8);
      if (Math.abs(k - c.k) < 0.001 && (k === 1 || k < 0.23)) continue;
      c.k = k > 0.995 ? 1 : k;
      const mat = c.m.material, see = c.k < 1;
      if (mat.transparent !== see) { mat.transparent = see; mat.depthWrite = !see; mat.needsUpdate = true; }
      mat.opacity = c.k;
    }
  }
  function wake(dt) {
    const B = boat.spec, sp = Math.abs(boat.v);
    for (let i = puffs.length - 1; i >= 0; i--) { puffs[i].age += dt; if (puffs[i].age >= puffs[i].life) puffs.splice(i, 1); }
    puffT -= dt * sp;
    if (sp > 0.8 && puffT <= 0 && puffs.length < FOAM) {
      puffT = Math.max(B.len * 0.16, sp * 0.12);
      const s = Math.sin(boat.h), c = Math.cos(boat.h), side = (puffs.length % 2 ? 1 : -1) * B.beam * 0.28, back = -B.len * 0.48 * Math.sign(boat.v);
      puffs.push({ x: boat.x + s * back + c * side, z: boat.z + c * back - s * side, y: boat.root.position.y, age: 0, life: 3 + B.len * 0.12, r: B.beam * 0.3, a: Math.min(0.55, 0.15 + sp / B.full * 0.4) });
    }
    foam.visible = puffs.length > 0;
    if (foam.visible) drawFoam();
  }

  // ---------- a skipper at the helm (the course: data/seaways.mjs) ----------
  let course = null; // { to (harbour), slot ({ x, z } of her berth there), plan, pts, i, stuck, tries }
  function sailTo(h, slot, leaving) {
    course = boat ? { to: h, slot, plan: planCourse(boat.id, boat.x, boat.z, h, { leaving, berth: slot }), pts: null, i: 0, stuck: 0, tries: 0, back: 0, lead: leaving ? 2 : 0 } : null;
  }
  // Every frame while he has the helm: what he does with it, { fx, fz, run } as steer takes them, or
  // { end: 'here' | 'none' | 'stuck' } when the voyage is over (null: no voyage)
  const HOLD = { fx: 0, fz: 0, run: false };
  function pilot(dt) {
    const c = course;
    if (!c || !aboard) return null;
    if (!c.pts) {
      const r = c.plan.step(4000);
      if (r === 'none') { course = null; return { end: 'none' }; }
      if (r !== 'done') return HOLD; // (still plotting it)
      c.pts = c.plan.points; c.i = 0;
    }
    const B = boat.spec, n = c.pts.length, home = Math.hypot(c.slot.x - boat.x, c.slot.z - boat.z);
    const inHarbour = c.i < c.lead || c.i >= n - 3; // (on her way out of a harbour, or into one)
    // (a turn of the course counts as reached once she is within her turning circle of it: else she
    // would go round and round it)
    const k = seaShare(seaAt(boat.x, boat.z, sea2).open), wide = Math.abs(boat.v) / (B.turn * (1 + 2 * k));
    let p = c.pts[c.i], d = Math.hypot(p.x - boat.x, p.z - boat.z);
    while (c.i < n - 1 && d < (inHarbour ? Math.max(10, B.len * 0.6) : Math.max(90, wide * 1.3))) { p = c.pts[++c.i]; d = Math.hypot(p.x - boat.x, p.z - boat.z); }
    if (c.i === n - 1 && d < Math.max(4, B.len * 0.3)) {
      if (Math.abs(boat.v) < 0.3) { course = null; return { end: 'here' }; }
      return { fx: 0, fz: -1, run: false };
    }
    const dh = Math.atan2(Math.sin(Math.atan2(p.x - boat.x, p.z - boat.z) - boat.h), Math.cos(Math.atan2(p.x - boat.x, p.z - boat.z) - boat.h));
    // aground (on something the chart missed, or come up against the shore): back her off, turning
    // her stern away, then mark the place and plot a new course from there
    if (c.back > 0) {
      c.back -= dt;
      if (c.back <= 0) c.plan = planCourse(boat.id, boat.x, boat.z, c.to, { berth: c.slot }), c.pts = null, c.lead = 0;
      return { fx: dh > 0 ? 1 : -1, fz: -1, run: false };
    }
    if (Math.abs(boat.v) < 0.2) c.stuck += dt; else c.stuck = 0;
    if (c.stuck > (Math.abs(dh) < 0.8 ? 4 : inHarbour ? 20 : 8)) {
      if (++c.tries > 4) { course = null; return { end: 'stuck' }; }
      if (!inHarbour && Math.abs(dh) < 0.8) markBlocked(boat.id, boat.x + Math.sin(boat.h) * 600, boat.z + Math.cos(boat.h) * 600);
      c.stuck = 0; c.back = 3 + B.len * 0.1;
      return { fx: 0, fz: -1, run: false };
    }
    // (slow in the harbours, at each end; out at sea as fast as she goes, and slower only to come round)
    const slow = c.i < c.lead || home < 350 || Math.abs(dh) > 1;
    // and she slows in time for a sharp turn ahead, so as not to run on past it (onto the land)
    let cap = Infinity;
    const q = c.pts[c.i + 1];
    if (q) {
      const a = Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - Math.atan2(p.x - boat.x, p.z - boat.z)));
      if (a > 0.25) cap = lerp(B.sea, B.full, Math.min(1, a / 1.2)) + d * 1.2;
    }
    // coming in to her berth she slows as she nears it, to stop where she should
    if (c.i >= n - 2) cap = Math.min(cap, 0.6 + home * 0.08);
    return { fx: THREE.MathUtils.clamp(-dh * 2, -1, 1), fz: Math.abs(dh) > 1.4 ? 0.3 : slow ? 0.45 : 1, run: !slow, cap };
  }

  // every frame while she is not being sailed: lying to her mooring, rocking; a hire running out
  function tick(dt, t) {
    if (!boat) return;
    checkT -= dt;
    if (checkT <= 0) {
      checkT = 1;
      // sold her, or gave her away
      if (!boat.hire && !game.has(boatItem(boat.id))) { drop(); remember(); return; }
      if (boat.hire && Date.now() > boat.hire) {
        // a hire runs on while you are aboard and can pay; nobody is ever left in the sea
        if (aboard && game.character.coins >= boat.spec.hire) { game.pay(boat.spec.hire); boat.hire = Date.now() + HIRE_MS; remember(); say(`Another hour's hire of the ${boat.spec.name} is paid`, 'note'); }
        else if (!aboard) { say(`Your hire of the ${boat.spec.name} is over: the harbour's crew has taken her back`, 'note'); drop(); remember(); return; }
      }
    }
    if (aboard) {
      saveT -= dt;
      if (saveT <= 0) { saveT = 20; remember(); }
      return;
    }
    // (only worth moving when someone is near enough to see her)
    const p = getPos();
    if (Math.abs(p.x - boat.x) + Math.abs(p.z - boat.z) > 600) { boat.root.visible = false; return; }
    boat.root.visible = true;
    place(t, dt);
    st.wind = windTo(); st.heading = boat.h; st.speed = 0; st.rudder = 0; st.sail = 0; st.row = 0;
    trim(boat.root, t, dt, st);
    if (puffs.length) wake(dt);
  }

  return {
    get aboard() { return aboard; },
    get steering() { return aboard && steering; },
    steer, tick, launch, leave, walk, turned, clearView, takeHelm, leaveHelm,
    deckAt: (x, z, y) => (boat ? deckAt(x, z, y) : null), // (her deck's height at a point of her own plan: for tests)
    // walking her deck, near enough to her helm to take it
    nearHelm: () => aboard && !steering && dp.distanceTo(boat.info.helm) < 1.8,
    helmName: () => (boat ? wheel() : null), // (her wheel, her tiller, or her oars)
    // the Open key: step aboard beside her, or off her
    interact() {
      if (aboard) return 'leave';
      if (!nearBoat()) return null;
      return board() ? 'board' : 'no';
    },
    near: () => !aboard && nearBoat(), // standing beside her (for the use prompt)
    // the boat you left out last time
    restore() {
      const b = cleanBoatOut(game.character.boat);
      if (b && (b.hire ? b.hire > Date.now() : game.has(boatItem(b.id)))) launch(b.id, b.x, b.z, b.h, b.hire);
      else if (game.character.boat) { game.character.boat = null; game.touch('bag'); }
    },
    remove() { course = null; drop(); remember(); },
    // the skipper: sail her to harbour `h` (to `slot`, her berth there), the helm each frame, the voyage now
    sailTo, pilot,
    stopCourse() { course = null; },
    voyage: () => (course ? { to: course.to, plotting: !course.pts } : null),
    hull: () => boat?.root || null, // (her model, to bump into: see hullBlocks)
    out: () => (boat ? { id: boat.id, hire: boat.hire, x: boat.x, z: boat.z, h: boat.h, aboard, speed: boat.v } : null),
    // at the helm: how you sit or stand, and how far back the camera goes
    seat: () => (aboard && steering ? { sit: !!boat.info.sit, astern: !!boat.info.astern, stroke: boat.stroke || 0, rowing: st.row > 0.02, cam: boat.info.cam, eye: boat.info.eye, wheel: !!boat.info.rig.wheel } : null),
    // for players close by: your boat while you are aboard her
    seen: () => (aboard ? { k: `b:${boat.id}`, x: boat.x, y: boat.root.position.y, z: boat.z, h: boat.h, air: 0, s: Math.round(boat.info.set * 10) / 10 } : null),
    dispose() { drop(); scene.remove(foam); foamGeo.dispose(); foam.material.dispose(); },
  };
}

// Another player's boat (others.js): her sails set as theirs are, riding the same swell
export function poseBoat(root, t, dt, sail, heading, speed) {
  const [, roll, pitch] = SWELL[root.userData.boat.id];
  root.rotation.set(Math.sin(t * 0.63 + root.position.z * 0.02) * pitch, heading, Math.sin(t * 0.9 + 1.3) * roll);
  trim(root, t, dt, { wind: Math.atan2(WIND.uWindDir.value.x, WIND.uWindDir.value.y), heading, speed, rudder: 0, sail, row: root.userData.boat.id === 'rowboat' && speed > 0.3 ? 0.5 : 0 });
}

// ---------- hulls are solid ----------
// Is a body from height y0 up to y1 standing at (x, z) inside this boat (`root`, as built by
// buildBoat, wherever it is in the scene)? Her plan is taken as pointed at both ends, and she is
// solid from below her keel to the top of her masts, so nobody walks, swims, rides or flies through
// her. (Stepping aboard is the Open key from beside her: see board.)
const HULL_PAD = 0.35;                  // (a body's own width, past her planking)
const hullTops = new Map();             // boat kind -> how high her masts reach over her waterline
const inv = new THREE.Matrix4(), hp = new THREE.Vector3(), hb = new THREE.Box3();
export function hullBlocks(root, x, z, y0, y1) {
  const id = root.userData.boat?.id, B = BOATS[id];
  if (!B || !root.parent) return false;
  const m = root.matrixWorld.elements, wy = m[13];
  if (Math.abs(x - m[12]) > B.len / 2 + 1 || Math.abs(z - m[14]) > B.len / 2 + 1) return false; // (nowhere near her)
  if (!hullTops.has(id)) hullTops.set(id, hb.setFromObject(root).max.y - wy);
  if (y1 < wy - B.draft - 0.4 || y0 > wy + hullTops.get(id)) return false;
  hp.set(x, Math.min(Math.max(wy, y0), y1), z).applyMatrix4(inv.copy(root.matrixWorld).invert());
  const half = B.len / 2 + HULL_PAD;
  if (Math.abs(hp.z) > half) return false;
  const f = hp.z / half; // (narrowing towards her bow and stern)
  return Math.abs(hp.x) < (B.beam / 2) * Math.sqrt(Math.max(0, 1 - f ** 4)) + HULL_PAD;
}
