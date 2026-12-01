// The monster homelands' towns. Each monster race starts in its own town, built in its own way
// round the waystone (world/spawn.js): three rings of houses along two ring roads, a great hall at
// the head of the north road, a wall with four gates and a watchtower either side of each, and a
// few of its people about. All of it stands on the land levelled for it (HOME_TOWN_R in
// world-layout.mjs), and all of it is solid, up to its own height (you can fly over a house, not
// through it).
//   Fairy Glade       mushroom houses under spotted caps, a giant mushroom hall, crystal lanterns
//   Dragon Nests      basalt longhouses with horned roofs, a stone wall, fire on the towers
//   Goblin Warrens    crooked plank huts under hide roofs, the Chief's round hall, a palisade
//   Slime Caves       domes of gel, a great dome with a glowing heart, pillars of gel
//   Naga Lake Temple  stone pavilions under tiered teal roofs, a stepped temple, obelisks
//   Lizardman Marsh   reed houses on stilts under thatch, a longhouse, a reed fence
import * as THREE from 'three';
import { buildSpawn, textTexture } from './spawn.js';
import { stoneWallMat, stoneBox } from './city.js';
import { mergeStill } from './merge.js';
import { GlowLight } from './lightpool.js';
import { surfaceAt, heightAt, HOME_TOWN_R } from '../data/world-layout.mjs';
import { allPortals } from '../data/portals.mjs';
import { RACES } from '../data/game-data.mjs';
import { buildCharacter, animateCharacter, bodyHeight } from '../characters/model.js';
import { lazyCharacter, isShown } from '../characters/crowd.js';

// ---------- the plan (metres from the waystone; +z is south) ----------
const RINGS = [[32, 8], [54, 12], [77, 16]]; // the rings of houses: how far out, and how many
const ROADS = [43, 65.5];                     // the two ring roads between them
const ROAD_W = 5;
const HALL_AT = 82;                           // the great hall, at the head of the north road
const WALL_R = HOME_TOWN_R - 3;
const GATE = 5;                               // half a gate's width
const GATES = [0, Math.PI / 2, Math.PI, -Math.PI / 2]; // south, east, north, west (angle from +z)

// ---------- materials and shapes ----------
const MATS = new Map();
const cached = (k, make) => { if (!MATS.has(k)) MATS.set(k, make()); return MATS.get(k); };
const plain = (color, rough = 0.9, metal = 0) => cached(`p${color}${rough}${metal}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
const glow = (color, k = 1.4) => cached(`g${color}${k}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.5 }));
const gel = (color) => cached(`j${color}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.18, roughness: 0.12, metalness: 0.1 }));
const UNIT = new THREE.BoxGeometry(1, 1, 1);
const GEOS = new Map();
const geo = (k, make) => { if (!GEOS.has(k)) GEOS.set(k, make()); return GEOS.get(k); };

// Shapes added to group `g`; every one is placed by the middle of its foot (x, y, z)
function kit(g) {
  const add = (m, x, y, z) => { m.position.set(x, y, z); g.add(m); return m; };
  const K = {
    box(mat, x, y, z, w, h, d, ry = 0, rx = 0) {
      const stone = !!mat.map;
      const m = add(new THREE.Mesh(stone ? stoneBox(w, h, d) : UNIT, mat), x, y + h / 2, z);
      if (!stone) m.scale.set(w, h, d);
      m.rotation.set(rx, ry, 0);
      return m;
    },
    cone: (mat, x, y, z, r, h, seg = 10, ry = 0) => { const m = add(new THREE.Mesh(geo(`k${seg}`, () => new THREE.ConeGeometry(1, 1, seg)), mat), x, y + h / 2, z); m.scale.set(r, h, r); m.rotation.y = ry; return m; },
    // half a ball, `sy` times as high as it is wide
    dome: (mat, x, y, z, r, sy = 1) => { const m = add(new THREE.Mesh(geo('dome', () => new THREE.SphereGeometry(1, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat), x, y, z); m.scale.set(r, r * sy, r); return m; },
    ball: (mat, x, y, z, r, sy = 1) => { const m = add(new THREE.Mesh(geo('ball', () => new THREE.SphereGeometry(1, 12, 8)), mat), x, y, z); m.scale.set(r, r * sy, r); return m; },
    // a gabled roof: w wide at its foot, h high, its ridge `len` long along z (or along x)
    roof(mat, x, y, z, w, h, len, alongX = false) {
      const m = add(new THREE.Mesh(geo('roof', () => { const s = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]), { depth: 1, bevelEnabled: false }); s.translate(0, 0, -0.5); return s; }), mat), x, y, z);
      m.scale.set(w, h, len);
      if (alongX) m.rotation.y = Math.PI / 2;
      return m;
    },
    // a horn or tusk: a cone leaning out by `lean` towards the side `ry` turns it to
    horn(mat, x, y, z, r, h, lean, ry = 0) { const m = add(new THREE.Mesh(geo('k8', () => new THREE.ConeGeometry(1, 1, 8)), mat), x, y + h / 2, z); m.scale.set(r, h, r); m.rotation.set(0, ry, lean, 'YXZ'); return m; },
  };
  // (a cylinder that narrows or widens to rTop is its own shape: it can't be made by scaling)
  K.cyl = (mat, x, y, z, r, h, seg = 10, rTop = r) => {
    if (rTop !== r) return add(new THREE.Mesh(new THREE.CylinderGeometry(rTop, r, h, seg), mat), x, y + h / 2, z);
    const m = add(new THREE.Mesh(geo(`c${seg}`, () => new THREE.CylinderGeometry(1, 1, 1, seg)), mat), x, y + h / 2, z);
    m.scale.set(r, h, r);
    return m;
  };
  return K;
}
const pick = (list, n) => list[((n % list.length) + list.length) % list.length];
const DARK = plain('#1a1410', 1);

// ---------- the six ways of building ----------
// Each has: home(K, big, n) and hall(K), which build round their own middle with the door to +z
// and give back their footprint ({ r } round or { w, d } square) and height h; tower(K) likewise;
// wall(K, len) builds one stretch of the town wall `len` long along x; and the colours of its
// roads (road), the hall's name (hall), and its wall: how long a stretch is (wallStep), and how
// thick (wallSolid) and high (wallH) it stands in your way.
const THEMES = {
  // ----- Fairy Glade -----
  glade: {
    road: '#cfc6e0', hall: 'Elder Bloom', wallStep: 5, wallSolid: 0.55, wallH: 1.4,
    home(K, big, n) {
      const R = big ? 3.5 : 2.7, H = big ? 5.6 : 4, cap = plain(pick(['#a25fc8', '#d0648f', '#5fa6cf', '#d98a55', '#7d64d0'], n), 0.7);
      K.cyl(plain('#efe6d6', 0.85), 0, -1.5, 0, R, H + 1.5, 14, R * 0.84);
      K.cyl(plain('#f6eede', 0.9), 0, H - 0.5, 0, R * 1.86, 0.35, 18, R * 1.95);
      K.dome(cap, 0, H - 0.2, 0, R * 1.95, 0.62);
      for (let i = 0; i < 8; i++) { const a = i * 2.4 + n, e = 0.35 + (i % 3) * 0.3, c = R * 1.93 * Math.cos(e); K.ball(plain('#fbf6ea', 0.8), Math.cos(a) * c, H - 0.2 + Math.sin(e) * R * 1.93 * 0.62, Math.sin(a) * c, 0.3 + (i % 2) * 0.16, 0.45); }
      K.box(plain('#6a4a34', 0.9), 0, 0, R * 0.92, 1.5, 2.3, 0.4); K.dome(plain('#6a4a34', 0.9), 0, 2.3, R * 0.92, 0.75, 1); K.box(DARK, 0, 0, R * 0.95, 1.1, 2.1, 0.4);
      for (const s of [-1, 1]) K.ball(glow('#ffe9a0', 1.3), Math.sin(s * 0.95) * R * 0.9, 2.4, Math.cos(s * 0.95) * R * 0.9, 0.42, 1);
      if (big) for (let i = 0; i < 5; i++) K.ball(glow('#ffe9a0', 1.3), Math.sin(i * 1.256 + 0.6) * R * 0.86, 4.3, Math.cos(i * 1.256 + 0.6) * R * 0.86, 0.3, 1);
      K.cyl(plain('#efe6d6', 0.85), -R * 0.9, H + R * 0.6, -R * 0.5, 0.3, 1.5, 8); K.dome(cap, -R * 0.9, H + R * 0.6 + 1.4, -R * 0.5, 0.65, 0.7);
      return { r: R + 0.2, h: H + R * 1.2 };
    },
    hall(K) {
      const stem = plain('#efe6d6', 0.85), cap = plain('#8f52c4', 0.7);
      K.cyl(stem, 0, -1.5, 0, 8, 15.5, 20, 6.6);
      K.cyl(plain('#f6eede', 0.9), 0, 13.2, 0, 17, 0.6, 24, 18);
      K.dome(cap, 0, 13.7, 0, 18, 0.6);
      for (let i = 0; i < 18; i++) { const a = i * 2.4, e = 0.25 + (i % 4) * 0.27, c = 17.8 * Math.cos(e); K.ball(plain('#fbf6ea', 0.8), Math.cos(a) * c, 13.7 + Math.sin(e) * 17.8 * 0.6, Math.sin(a) * c, 0.9 + (i % 3) * 0.4, 0.4); }
      for (const [sx, h, r] of [[-11, 8, 3.2], [11, 6.5, 2.8]]) { K.cyl(stem, sx, -1.5, 3, r, h + 1.5, 12, r * 0.8); K.dome(plain(sx < 0 ? '#d0648f' : '#5fa6cf', 0.7), sx, h - 0.2, 3, r * 2, 0.62); }
      K.box(plain('#6a4a34', 0.9), 0, 0, 7.6, 4.6, 6, 0.8); K.box(DARK, 0, 0, 7.75, 3.6, 5.4, 0.8);
      for (let i = 0; i < 9; i++) { const a = (i - 4) * 0.52; if (Math.abs(a) > 0.4) K.ball(glow('#ffe9a0', 1.3), Math.sin(a) * 7.3, 5 + (i % 2) * 3.5, Math.cos(a) * 7.3, 0.7, 1.2); }
      K.cyl(stem, 0, 24, 0, 0.7, 6, 8, 0.3); K.cone(glow('#e6a8ff', 1.8), 0, 29, 0, 1.6, 5, 6); K.cone(glow('#e6a8ff', 1.8), 0, 27.4, 0, 1.6, 1.6, 6).rotation.x = Math.PI;
      return { r: 8.4, h: 25, sign: [7.9, 7], posts: [[-11, 3, 3.2, 8], [11, 3, 2.8, 6.5]] };
    },
    tower(K) {
      K.cyl(plain('#efe6d6', 0.85), 0, -1.5, 0, 1.7, 18.5, 10, 1.1);
      K.dome(plain('#7d64d0', 0.7), 0, 16.4, 0, 4, 0.6);
      K.cyl(plain('#f6eede', 0.9), 0, 16.1, 0, 3.8, 0.3, 14);
      K.cone(glow('#e6a8ff', 1.8), 0, 19.6, 0, 0.8, 3, 6);
      return { r: 1.9, h: 19 };
    },
    wall(K, len, i) {
      K.cyl(plain('#8a7a9a', 0.8), 0, -0.5, 0, 0.22, 3.2, 6); K.ball(glow(pick(['#e6a8ff', '#a0e8ff', '#ffe9a0'], i), 1.6), 0, 3, 0, 0.42);
      K.box(plain('#4f7a44', 0.95), 0, -0.3, 0, len, 1.3, 0.9); // a clipped hedge between the lantern posts
    },
  },
  // ----- Dragon Nests -----
  nests: {
    road: '#5a5350', hall: 'Wyrm Hall', wallStep: 4, wallSolid: 1, wallH: 4.2,
    home(K, big, n) {
      const w = big ? 10 : 7.6, d = big ? 9 : 7, wh = 3.8, rh = w * 0.62, st = stoneWallMat('#4a4446'), slate = plain(pick(['#5a1f18', '#43202a', '#3a2622'], n), 0.8), bone = plain('#d9cfba', 0.7);
      K.box(st, 0, -1.5, 0, w, wh + 1.5, d);
      K.roof(slate, 0, wh, 0, w + 1.2, rh, d + 1.4);
      for (const s of [-1, 1]) { K.box(st, 0, wh, s * (d / 2 - 0.2), w - 0.4, rh * 0.5, 0.4); K.horn(bone, 0, wh + rh - 0.4, s * (d / 2 + 0.5), 0.3, 2.4, 0, 0).rotation.x = s * 0.7; }
      K.box(plain('#2a2224', 0.9), 0, 0, d / 2 + 0.1, 2, 2.9, 0.3); K.box(DARK, 0, 0, d / 2 + 0.16, 1.4, 2.5, 0.3);
      for (const s of [-1, 1]) { K.box(glow('#ff6a20', 1.5), s * (w / 2 - 1.6), 1.6, d / 2 + 0.05, 0.5, 1.4, 0.1); K.box(glow('#ff6a20', 1.5), s * (w / 2 + 0.05), 1.6, 0, 0.1, 1.4, 0.5); }
      K.box(st, w / 2 - 1.4, wh, -d / 4, 1.2, rh + 0.8, 1.2); K.box(glow('#ff7a28', 1.8), w / 2 - 1.4, wh + rh + 0.8, -d / 4, 0.8, 0.15, 0.8);
      return { w, d, h: wh + rh };
    },
    hall(K) {
      const st = stoneWallMat('#3e383a'), st2 = stoneWallMat('#4c4648'), slate = plain('#5a1f18', 0.8), bone = plain('#d9cfba', 0.7), lava = glow('#ff6a20', 1.6);
      K.box(st2, 0, -1.5, 0, 30, 2.7, 20); K.box(st, 0, 1.2, 0, 26, 9, 16);
      K.roof(slate, 0, 10.2, 0, 28.5, 11, 18.5, true);
      for (const s of [-1, 1]) { K.box(st, s * 12.8, 10.2, 0, 0.5, 5.5, 15.5); for (const t of [-1, 1]) K.horn(bone, s * 14, 9.5, t * 7, 0.7, 7, -s * 0.5, 0); K.horn(bone, s * 13, 20.4, 0, 0.55, 5, -s * 0.9, 0); }
      for (let i = 0; i < 6; i++) K.horn(bone, -10 + i * 4, 21, 0, 0.35, 2.6, 0, 0);
      K.box(st2, 0, 1.2, 8.3, 8, 8, 1.2); K.box(DARK, 0, 1.2, 8.5, 5, 6.5, 1.2);
      for (let i = 0; i < 6; i++) K.box(st2, 0, 1.2 - (i + 1) * 0.45, 9.6 + i * 0.7, 9, 0.45, 0.7);
      for (const s of [-1, 1]) { for (const x of [5.5, 9.5]) K.box(lava, s * x, 4, 8.03, 0.9, 4, 0.1); K.cyl(st2, s * 6.5, 1.2, 11, 0.7, 2.4, 8, 1); K.cone(lava, s * 6.5, 3.6, 11, 0.9, 2, 8); }
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) K.box(lava, -7.5 + i * 5, 4, s * 8.03, 0.9, 4, 0.1);
      return { w: 30, d: 20, h: 21, sign: [8.95, 8.6] };
    },
    tower(K) {
      const st = stoneWallMat('#3e383a');
      K.box(st, 0, -1.5, 0, 4.4, 19.5, 4.4); K.box(stoneWallMat('#4c4648'), 0, 18, 0, 6, 1.4, 6);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.horn(plain('#d9cfba', 0.7), x * 2.7, 19.4, z * 2.7, 0.4, 3, 0, 0);
      K.cyl(st, 0, 19.4, 0, 1.3, 0.8, 8); K.cone(glow('#ff6a20', 2), 0, 20.2, 0, 1.1, 3, 8);
      for (let f = 0; f < 3; f++) K.box(glow('#ff6a20', 1.5), 0, 4 + f * 5, 2.22, 0.5, 1.8, 0.1);
      return { r: 2.9, h: 20 };
    },
    wall(K, len, i) {
      K.box(stoneWallMat('#3e383a'), 0, -1, 0, len + 0.1, 4.2, 1.6);
      K.box(stoneWallMat('#4c4648'), 0, 3.2, 0, len * 0.5, 1, 1.6);
      if (i % 3 === 0) K.horn(plain('#d9cfba', 0.7), 0, 4.2, 0, 0.28, 2, 0, 0);
    },
  },
  // ----- Goblin Warrens -----
  warrens: {
    road: '#6e5a40', hall: "Chief's Hall", wallStep: 1, wallSolid: 0.6, wallH: 4.6,
    home(K, big, n) {
      const w = big ? 8.6 : 6.4, d = big ? 7 : 5.6, wh = 2.9, plank = plain(pick(['#6b5236', '#5c4830', '#77603e'], n), 0.95), hide = plain(pick(['#8a6a40', '#7a5a3a', '#95703e'], n + 1), 0.95);
      K.box(stoneWallMat('#6a6258'), 0, -1.5, 0, w + 0.4, 2, d + 0.4);
      K.box(plank, 0, 0.5, 0, w, wh, d).rotation.z = 0.03 * (n % 2 ? 1 : -1);
      for (let i = 0; i < 4; i++) K.box(plain('#4a3824', 0.95), -w / 2 + 0.6 + i * (w - 1.2) / 3, 0.5, d / 2 + 0.06, 0.25, wh, 0.12);
      K.box(hide, 0, wh + 1.2, 0.2, w + 1.4, 0.3, d + 2, 0, 0.3); K.box(plank, 0, wh + 0.4, -d / 2 + 0.2, w, 1.7, 0.3);
      K.box(plain('#5a4630', 0.95), w * 0.2, wh + 1.45, 0.6, 2, 0.12, 1.6, 0.4, 0.3); K.box(plain('#a8854a', 0.95), -w * 0.25, wh + 1.2, 1.6, 1.6, 0.12, 1.3, -0.3, 0.3);
      K.box(plain('#7a5a3a', 0.95), 0, 0.5, d / 2 + 0.12, 1.3, 2, 0.12); K.box(DARK, 0.2, 0.5, d / 2 + 0.1, 1.3, 2, 0.1);
      for (const s of [-1, 1]) K.horn(plain('#e0d6bc', 0.7), s * 1.1, 2.4, d / 2 + 0.3, 0.14, 1.1, -s * 0.5, 0);
      K.box(glow('#ffa040', 0.9), -w / 2 + 1.3, 1.7, d / 2 + 0.04, 0.8, 0.7, 0.08);
      K.cyl(plain('#3a3430', 0.8), w / 2 - 1, wh + 0.6, -d / 4, 0.22, 2.2, 6).rotation.z = 0.15;
      return { w: w + 0.4, d: d + 0.4, h: wh + 2.4 };
    },
    hall(K) {
      const plank = plain('#6b5236', 0.95), hide = plain('#8a6a40', 0.95), tusk = plain('#e0d6bc', 0.7);
      K.cyl(stoneWallMat('#6a6258'), 0, -1.5, 0, 11, 2.5, 20); K.cyl(plank, 0, 1, 0, 10, 6.5, 20);
      for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2; K.box(plain('#4a3824', 0.95), Math.sin(a) * 10.05, 1, Math.cos(a) * 10.05, 0.4, 6.5, 0.3, a); }
      K.cone(hide, 0, 7.3, 0, 12.6, 10, 20); K.cone(plain('#7a5a3a', 0.95), 0, 15, 0, 4.5, 4, 12); K.cyl(plain('#3a3430', 0.8), 0, 18, 0, 0.5, 2, 8);
      for (let i = 0; i < 7; i++) K.box(plain(i % 2 ? '#a8854a' : '#5a4630', 0.95), Math.sin(i * 0.9) * 8, 10 + (i % 3) * 1.4, Math.cos(i * 0.9) * 8, 3, 0.15, 2.4, i * 0.9, 0.62);
      K.box(DARK, 0, 1, 9.75, 3.6, 5, 0.8);
      for (const s of [-1, 1]) { K.horn(tusk, s * 3.4, 1, 10.6, 0.7, 8, -s * 0.35, 0); K.horn(tusk, s * 6.5, 1, 9.2, 0.5, 5.5, -s * 0.3, 0); K.cyl(plain('#4a3824', 0.95), s * 8, 0, 13, 0.2, 7, 6); K.box(plain('#5a8a2a', 0.9), s * 8 + 0.9, 4.2, 13, 1.6, 2.6, 0.1); K.ball(tusk, s * 8, 7.3, 13, 0.5, 1.1); }
      for (let i = 0; i < 5; i++) K.box(stoneWallMat('#6a6258'), 0, 1 - (i + 1) * 0.4, 10.6 + i * 0.6, 6, 0.4, 0.6);
      return { r: 11, h: 17, sign: [10.2, 7.4] };
    },
    tower(K) {
      const log = plain('#5c4830', 0.95);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = K.cyl(log, x * 1.9, -1.5, z * 1.9, 0.26, 14.5, 6); p.rotation.set(z * 0.06, 0, -x * 0.06); }
      for (const y of [4, 8]) for (const s of [-1, 1]) { K.box(log, 0, y, s * 1.7, 3.6, 0.2, 0.2).rotation.z = s * 0.5; K.box(log, s * 1.7, y, 0, 0.2, 0.2, 3.6).rotation.x = s * 0.5; }
      K.box(log, 0, 12.4, 0, 4.6, 0.3, 4.6);
      for (const s of [-1, 1]) { K.box(log, 0, 12.7, s * 2.2, 4.6, 1.1, 0.2); K.box(log, s * 2.2, 12.7, 0, 0.2, 1.1, 4.6); }
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.cyl(log, x * 2.1, 12.7, z * 2.1, 0.14, 3, 5);
      K.cone(plain('#8a6a40', 0.95), 0, 15.6, 0, 3.8, 2.6, 4, Math.PI / 4);
      K.ball(glow('#ffa040', 1.4), 0, 14.2, 0, 0.35);
      return { r: 2.6, h: 17 };
    },
    wall(K, len, i) {
      const h = 4.3 + ((i * 7) % 5) * 0.14;
      K.cyl(plain('#6a4a2c', 0.95), 0, -0.6, 0, 0.52, h + 0.6, 6); K.cone(plain('#8a6a44', 0.9), 0, h, 0, 0.5, 0.9, 6);
    },
  },
  // ----- Slime Caves -----
  slimecaves: {
    road: '#5a6a70', hall: 'Great Dome', wallStep: 5, wallSolid: 0.65, wallH: 3,
    home(K, big, n) {
      const R = big ? 4.4 : 3.3, col = pick(['#4fa8dc', '#55c49a', '#44b8c0', '#8a78e0', '#62b85a'], n);
      K.cyl(stoneWallMat('#5a6266'), 0, -1.5, 0, R + 0.5, 1.9, 16);
      K.dome(gel(col), 0, 0.3, 0, R, 0.82);
      K.ball(glow('#d8fbff', 0.9), 0, R * 0.42, 0, R * 0.3);
      K.ball(DARK, 0, 1.1, R * 0.93, 1.1, 1.25); K.dome(stoneWallMat('#5a6266'), 0, 0.3, R * 0.86, 1.5, 1.2);
      for (let i = 0; i < 4; i++) { const a = n + i * 1.7; K.ball(gel(col), Math.cos(a) * R * 0.75, 0.3 + R * 0.55 + (i % 2) * 0.5, Math.sin(a) * R * 0.75, 0.5 + (i % 3) * 0.22); }
      for (const s of [-1, 1]) K.ball(glow('#d8fbff', 1.2), Math.sin(s * 0.9) * R * 0.86, R * 0.42, Math.cos(s * 0.9) * R * 0.86, 0.4);
      return { r: R + 0.4, h: R * 0.9 };
    },
    hall(K) {
      const st = stoneWallMat('#5a6266');
      K.cyl(st, 0, -1.5, 0, 14, 2.3, 24);
      K.dome(gel('#3f9fd8'), 0, 0.8, 0, 13, 0.85);
      K.ball(glow('#d8fbff', 1.4), 0, 6, 0, 3.4);
      for (let i = 0; i < 5; i++) { const a = 0.63 + i * 1.257; K.dome(gel(pick(['#55c49a', '#8a78e0', '#44b8c0'], i)), Math.sin(a) * 13, 0.3, Math.cos(a) * 13, 4.6, 0.85); K.ball(glow('#d8fbff', 1), Math.sin(a) * 13, 2, Math.cos(a) * 13, 1.2); }
      K.dome(st, 0, 0.8, 12, 4, 1.3); K.ball(DARK, 0, 2.6, 12.9, 2.8, 1.3);
      for (let i = 0; i < 9; i++) { const a = i * 0.7; K.ball(gel('#3f9fd8'), Math.sin(a) * 6.5, 10.4 + (i % 3) * 0.5, Math.cos(a) * 6.5, 1 + (i % 2) * 0.6); }
      K.ball(gel('#8a78e0'), 0, 13, 0, 2.2); K.ball(glow('#d8fbff', 1.6), 0, 16, 0, 0.9);
      return { r: 14, h: 15, sign: [15.2, 6.4] };
    },
    tower(K) {
      K.cyl(stoneWallMat('#5a6266'), 0, -1.5, 0, 2.6, 2.3, 12);
      let y = 0.8;
      for (const [r, c] of [[2.4, '#3f9fd8'], [2, '#44b8c0'], [1.6, '#55c49a'], [1.2, '#8a78e0']]) { K.ball(gel(c), 0, y + r * 0.85, 0, r, 0.9); y += r * 1.5; }
      K.ball(glow('#d8fbff', 1.8), 0, y + 0.6, 0, 0.75);
      return { r: 2.7, h: y + 1.4 };
    },
    wall(K, len, i) {
      K.cyl(gel(pick(['#3f9fd8', '#55c49a', '#8a78e0'], i)), 0, -0.5, 0, 0.6, 3, 8, 0.4); K.ball(glow('#d8fbff', 1.4), 0, 2.9, 0, 0.5);
      K.box(stoneWallMat('#5a6266'), 0, -0.4, 0, len, 1.1, 0.9); K.dome(gel('#44b8c0'), len / 2, 0.6, 0, 0.8, 0.7);
    },
  },
  // ----- Naga Lake Temple -----
  temple: {
    road: '#b9b29c', hall: 'Temple of the Deep', wallStep: 3, wallSolid: 0.55, wallH: 1.9,
    home(K, big, n) {
      const w = big ? 9 : 6.8, d = big ? 7.6 : 6, st = stoneWallMat('#c9c2ae'), tile = plain(pick(['#2f8f8a', '#2a7a90', '#3a9a78'], n), 0.6), gold = plain('#d8b040', 0.4, 0.6);
      K.box(stoneWallMat('#a8a290'), 0, -1.5, 0, w + 2, 2.3, d + 2);
      for (let i = 0; i < 2; i++) K.box(stoneWallMat('#a8a290'), 0, -0.1 - i * 0.4, d / 2 + 1.3 + i * 0.5, 3, 0.4 + i * 0.4, 0.5);
      K.box(st, 0, 0.8, 0, w, 3.4, d);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { K.cyl(st, sx * (w / 2 + 0.5), 0.8, sz * (d / 2 + 0.5), 0.32, 3.4, 8); K.box(st, sx * (w / 2 + 0.5), 4.1, sz * (d / 2 + 0.5), 0.9, 0.25, 0.9); }
      K.box(tile, 0, 4.3, 0, w + 2.6, 0.4, d + 2.6); K.box(st, 0, 4.7, 0, w * 0.7, 0.9, d * 0.7); K.box(tile, 0, 5.6, 0, w * 0.7 + 1.6, 0.35, d * 0.7 + 1.6);
      K.cone(tile, 0, 5.95, 0, Math.min(w, d) * 0.42, 1.6, 4, Math.PI / 4); K.cone(gold, 0, 7.4, 0, 0.22, 1, 6);
      K.box(plain('#2f8f8a', 0.6), 0, 0.8, d / 2 + 0.06, 2, 2.9, 0.2); K.box(DARK, 0, 0.8, d / 2 + 0.1, 1.4, 2.5, 0.2);
      for (const s of [-1, 1]) K.box(glow('#8af0e0', 1.1), s * (w / 2 - 1.3), 2.2, d / 2 + 0.04, 0.6, 1.2, 0.08);
      return { w: w + 2, d: d + 2, h: 7.6 };
    },
    hall(K) {
      const st = stoneWallMat('#c9c2ae'), st2 = stoneWallMat('#a8a290'), tile = plain('#2f8f8a', 0.6), gold = plain('#d8b040', 0.4, 0.6), orb = glow('#8af0e0', 1.6);
      [[32, 4.5], [25, 4], [18, 4]].forEach(([s, h], i) => K.box(i % 2 ? st : st2, 0, i ? 3 + (i - 1) * 4 : -1.5, 0, s, h, s));
      for (let i = 0; i < 22; i++) K.box(st2, 0, -0.5, 9.2 + (22 - i) * 0.5, 7, 0.5 * (i + 1), 0.5); // the long stair up the front
      K.box(st, 0, 11, 0, 10, 5.5, 10);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { K.cyl(st, sx * 6.4, 11, sz * 6.4, 0.6, 5.5, 10); K.cyl(st2, sx * 15, 3, sz * 15, 0.8, 6, 8); K.ball(orb, sx * 15, 9.8, sz * 15, 0.9); K.cyl(st2, sx * 11.5, 7, sz * 11.5, 0.6, 4.5, 8); K.ball(orb, sx * 11.5, 12.2, sz * 11.5, 0.7); }
      K.box(tile, 0, 16.5, 0, 15, 0.6, 15); K.box(st, 0, 17.1, 0, 7, 1.6, 7); K.box(tile, 0, 18.7, 0, 10, 0.5, 10);
      K.cone(tile, 0, 19.2, 0, 4.6, 3.6, 4, Math.PI / 4); K.cone(gold, 0, 22.6, 0, 0.5, 2.6, 6); K.ball(orb, 0, 25.6, 0, 0.7);
      K.box(DARK, 0, 11, 5.05, 3, 4.4, 0.2); K.box(tile, 0, 15.4, 5.1, 4.2, 0.5, 0.3);
      return { w: 32, d: 32, h: 23, sign: [16.1, 5.2] };
    },
    tower(K) {
      K.box(stoneWallMat('#a8a290'), 0, -1.5, 0, 4.4, 2.7, 4.4);
      K.cyl(stoneWallMat('#c9c2ae'), 0, 1.2, 0, 2.2, 15, 4, 1.2).rotation.y = Math.PI / 4;
      K.box(glow('#8af0e0', 1.3), 0, 8, 0, 2.6, 0.5, 2.6);
      K.cone(plain('#d8b040', 0.4, 0.6), 0, 16.2, 0, 1.25, 2.4, 4, Math.PI / 4);
      return { r: 2.6, h: 18.6 };
    },
    wall(K, len) {
      K.box(stoneWallMat('#c9c2ae'), 0, -0.6, 0, 0.7, 2.5, 0.7); K.cone(plain('#2f8f8a', 0.6), 0, 1.9, 0, 0.55, 0.6, 4, Math.PI / 4);
      K.box(stoneWallMat('#a8a290'), 0, -0.6, 0, len, 1, 0.5); K.box(stoneWallMat('#c9c2ae'), 0, 1.1, 0, len, 0.25, 0.45);
      for (const s of [-1, 1]) K.box(stoneWallMat('#c9c2ae'), s * len / 4, 0.4, 0, 0.3, 0.7, 0.3);
    },
  },
  // ----- Lizardman Marsh -----
  marsh: {
    road: '#7a6a48', hall: 'Scale Lodge', wallStep: 2.4, wallSolid: 0.6, wallH: 2,
    home(K, big, n) {
      const w = big ? 9 : 6.6, d = big ? 7 : 5.6, P = 1.7, wood = plain('#5c4830', 0.95), reed = plain(pick(['#b8a468', '#a89658', '#c2ae74'], n), 0.95), thatch = plain(pick(['#8a7a3e', '#7a6c36', '#96843e'], n + 1), 1);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.cyl(wood, sx * (w / 2), -1.5, sz * (d / 2), 0.2, P + 4.4, 6);
      K.box(wood, 0, P - 0.25, 0, w + 1.4, 0.25, d + 1.4);
      K.box(reed, 0, P, 0, w, 2.6, d);
      for (let i = 0; i < 5; i++) K.box(wood, -w / 2 + 0.3 + i * (w - 0.6) / 4, P, d / 2 + 0.05, 0.14, 2.6, 0.1);
      const roof = K.cone(thatch, 0, P + 2.6, 0, 1, 3.4, 4, Math.PI / 4); roof.scale.set((w + 1.8) * 0.72, 3.4, (d + 1.8) * 0.72);
      K.box(thatch, 0, P + 5.6, 0, w * 0.3, 0.35, 0.5);
      K.box(DARK, 0, P, d / 2 + 0.08, 1.3, 2.1, 0.1);
      K.box(wood, 0, P / 2 - 0.3, d / 2 + 2.2, 1.6, 0.14, 3.6, 0, 0.5); // the ramp of planks up to the door
      K.box(glow('#ffc060', 0.9), w / 2 - 1.4, P + 1.3, d / 2 + 0.06, 0.7, 0.7, 0.06);
      if (n % 2) { K.cyl(wood, w / 2 + 1.6, -0.5, d / 2 + 1.5, 0.3, 4, 8); for (let i = 0; i < 3; i++) K.box(plain(pick(['#b03a2a', '#2f8a6a', '#d8a030'], i + n), 0.8), w / 2 + 1.6, 1 + i * 0.9, d / 2 + 1.5, 0.75, 0.3, 0.75); }
      return { w: w + 1.4, d: d + 1.4, h: P + 6, posts: n % 2 ? [[w / 2 + 1.6, d / 2 + 1.5, 0.55, 3.5]] : [] };
    },
    hall(K) {
      const wood = plain('#5c4830', 0.95), reed = plain('#b8a468', 0.95), thatch = plain('#8a7a3e', 1), P = 2.4;
      for (let i = 0; i < 6; i++) for (const sz of [-1, 1]) K.cyl(wood, -13 + i * 5.2, -1.5, sz * 5.6, 0.32, P + 6.2, 6);
      K.box(wood, 0, P - 0.35, 0, 30, 0.35, 14); K.box(reed, 0, P, 0, 27, 4.7, 11);
      for (let i = 0; i < 12; i++) K.box(wood, -13 + i * 2.36, P, 5.55, 0.2, 4.7, 0.15);
      K.roof(thatch, 0, P + 4.7, 0, 14.5, 7.5, 30, true);
      for (const s of [-1, 1]) K.box(reed, s * 13.4, P + 4.7, 0, 0.3, 3.6, 5.4);
      for (let i = 0; i < 11; i++) K.horn(plain('#d8d0b8', 0.7), -12.5 + i * 2.5, P + 12, 0, 0.26, 1.8 + (i % 2) * 0.6, 0, 0);
      K.box(DARK, 0, P, 5.6, 3.2, 3.8, 0.2);
      K.box(wood, 0, P / 2 - 0.4, 10.2, 4.6, 0.2, 6.8, 0, 0.36);
      for (const s of [-1, 1]) { K.cyl(wood, s * 4.4, -0.5, 13, 0.55, 8, 8); for (let i = 0; i < 6; i++) K.box(plain(pick(['#b03a2a', '#2f8a6a', '#d8a030'], i), 0.8), s * 4.4, 1 + i * 1.05, 13, 1.35, 0.4, 1.35); K.horn(plain('#d8d0b8', 0.7), s * 4.4, 7.5, 13, 0.3, 1.6, 0, 0); K.box(glow('#ffc060', 1), s * 8, P + 2, 5.56, 1.1, 1.1, 0.06); }
      return { w: 30, d: 14, h: 15, sign: [5.75, 7.1], posts: [[-4.4, 13, 0.7, 7.5], [4.4, 13, 0.7, 7.5]] };
    },
    tower(K) {
      const wood = plain('#6a5a34', 0.95);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) K.cyl(wood, x * 1.6, -1.5, z * 1.6, 0.2, 15.5, 6);
      for (const y of [3.5, 7, 10.5]) for (const s of [-1, 1]) { K.box(wood, 0, y, s * 1.6, 3.4, 0.16, 0.16); K.box(wood, s * 1.6, y, 0, 0.16, 0.16, 3.4); }
      K.box(wood, 0, 11.5, 0, 4.4, 0.25, 4.4);
      for (const s of [-1, 1]) { K.box(plain('#b8a468', 0.95), 0, 11.75, s * 2.1, 4.4, 1, 0.12); K.box(plain('#b8a468', 0.95), s * 2.1, 11.75, 0, 0.12, 1, 4.4); }
      K.cone(plain('#8a7a3e', 1), 0, 14, 0, 3.7, 3, 4, Math.PI / 4);
      K.ball(glow('#ffc060', 1.4), 0, 13, 0, 0.35);
      return { r: 2.3, h: 17 };
    },
    wall(K, len, i) {
      K.cyl(plain('#5c4830', 0.95), 0, -0.5, 0, 0.16, 2.6 + (i % 3) * 0.2, 6);
      for (const y of [0.6, 1.4]) K.box(plain('#6a5a34', 0.95), 0, y, 0, len, 0.14, 0.1);
      K.box(plain('#b8a468', 0.95), 0, 0, 0, len, 1.7, 0.06);
    },
  },
};

// ---------- solid things ----------
// circles covering a footprint standing at (x, z) and turned by `rot`, solid from y up h metres
function footprint(out, x, z, rot, shape, y, h) {
  const put = (lx, lz, r, hh = h) => out.push({ x: x + lx * Math.cos(rot) + lz * Math.sin(rot), z: z - lx * Math.sin(rot) + lz * Math.cos(rot), r, kind: 'wall', built: true, y, height: hh });
  // (posts standing out past the footprint, like a hall's totems by its steps: [x, z, r, h])
  for (const [px, pz, pr, ph] of shape.posts || []) put(px, pz, pr + 0.1, ph + 1);
  if (shape.r) {
    if (shape.r <= 3.6) { put(0, 0, shape.r + 0.1); return; }
    // (rings of small circles: the collision grid only looks 8 m round you, so one huge circle could
    // be missed. The outer ring close and right at the face, so it is solid as drawn all the way round:
    // big circles a step apart left the face between them half a metre soft)
    { const R = shape.r - 0.85, n = Math.ceil((Math.PI * 2 * R) / 1.2); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; put(Math.cos(a) * R, Math.sin(a) * R, 1); } }
    for (let R = shape.r - 2.4; R > 0.4; R -= 2.6) { const n = Math.max(1, Math.ceil((Math.PI * 2 * R) / 2.4)); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; put(Math.cos(a) * R, Math.sin(a) * R, 1.5); } }
    put(0, 0, 1.5);
    return;
  }
  // a rectangle: a close row of circles round its edge, reaching a hair past each face (a grid of
  // circles each just touching the face only met it at a point, and you sank in between), and the
  // inside filled
  const W = shape.w / 2, D = shape.d / 2, e = Math.min(1, W, D), i0 = e - 0.15;
  const edge = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / 1.2)); for (let k = 0; k <= n; k++) put(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, e); };
  edge(-W + i0, -D + i0, W - i0, -D + i0); edge(-W + i0, D - i0, W - i0, D - i0);
  edge(-W + i0, -D + i0, -W + i0, D - i0); edge(W - i0, -D + i0, W - i0, D - i0);
  const r = Math.min(1.5, W, D), nx = Math.max(1, Math.ceil((shape.w - 2 * r) / (r * 1.5))), nz = Math.max(1, Math.ceil((shape.d - 2 * r) / (r * 1.5)));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) put(-W + r + ((shape.w - 2 * r) * i) / nx, -D + r + ((shape.d - 2 * r) * j) / nz, r);
}

// A road that lies on the land: a ribbon `w` wide along the points [x, z] (from the waystone)
function ribbon(points, w, at, closed = false, lift = 0.1) {
  const pos = [], idx = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const a = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)], b = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1;
    for (const s of [-1, 1]) { const x = points[i][0] - (dz / L) * s * w / 2, z = points[i][1] + (dx / L) * s * w / 2; pos.push(x, at(x, z) + lift, z); }
  }
  for (let i = 0; i < (closed ? n : n - 1); i++) { const a = i * 2, b = ((i + 1) % n) * 2; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// `place` is a monster race's homeland (PLACES with `home`). Gives back what buildSpawn does.
export function buildHomeTown(place) {
  const T = THEMES[place.id];
  const centre = buildSpawn(place, { lanterns: false }); // (the town's wall marks the safe ground instead)
  if (!T) return centre;
  const g = centre.group, cx = place.x, cz = place.z, baseY = heightAt(cx, cz);
  const solid = [...centre.solid];
  const at = (x, z) => surfaceAt(cx + x, cz + z) - baseY;
  const fixed = new THREE.Group();
  g.add(fixed);
  // where something stands: at (x, z), turned to face the waystone, on the highest ground under it
  const stand = (x, z, build, turn = Math.atan2(-x, -z)) => {
    const b = new THREE.Group();
    const shape = build(kit(b));
    const R = shape.r || Math.hypot(shape.w, shape.d) / 2;
    let y = at(x, z);
    for (let k = 0; k < 4; k++) y = Math.max(y, at(x + Math.cos(k * Math.PI / 2) * R, z + Math.sin(k * Math.PI / 2) * R));
    b.position.set(x, y, z); b.rotation.y = turn;
    fixed.add(b);
    footprint(solid, cx + x, cz + z, turn, shape, baseY + y - 1, shape.h + 1);
    return { shape, y, turn };
  };
  // the portal hall and the roads keep their ground clear
  const portal = allPortals().find((p) => Math.hypot(p.x - cx, p.z - cz) < HOME_TOWN_R);
  const clear = (x, z, r) => {
    if (portal && Math.hypot(cx + x - portal.x, cz + z - portal.z) < r + 13) return false;
    if (Math.hypot(x, z + HALL_AT) < r + 21) return false;
    return Math.min(Math.abs(x), Math.abs(z)) > r + ROAD_W / 2 + 0.5;
  };

  // the houses, ring by ring (every third one a big one), each facing the waystone
  let n = place.id.length;
  RINGS.forEach(([R, count], ring) => {
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count) * Math.PI * 2, x = Math.sin(a) * R, z = Math.cos(a) * R;
      const k = n++, big = (i + ring) % 3 === 0;
      if (clear(x, z, big ? 5 : 4)) stand(x, z, (K) => T.home(K, big, k));
    }
  });
  // the great hall at the head of the north road, with its name over the door
  const hall = stand(0, -HALL_AT, (K) => T.hall(K), 0);
  const [sz, sy] = hall.shape.sign;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(7, 1.3), new THREE.MeshBasicMaterial({ map: textTexture(T.hall, { board: true }) }));
  sign.position.set(0, hall.y + sy, -HALL_AT + sz + 0.06);
  g.add(sign);
  const hallLight = new GlowLight('#ffd9a0', 30, 34, 1.5);
  hallLight.position.set(0, hall.y + 5, -HALL_AT + sz + 4);
  g.add(hallLight);

  // the wall, with a gate where each road leaves the town and a watchtower either side of it
  const steps = Math.round((2 * Math.PI * WALL_R) / T.wallStep), len = (2 * Math.PI * WALL_R) / steps;
  const gateHalf = (GATE + 4.5) / WALL_R; // (the gate, and the towers beside it)
  for (let i = 0; i < steps; i++) {
    const a = ((i + 0.5) / steps) * Math.PI * 2;
    if (GATES.some((ga) => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < gateHalf)) continue;
    const x = Math.sin(a) * WALL_R, z = Math.cos(a) * WALL_R, y = at(x, z);
    const b = new THREE.Group();
    T.wall(kit(b), len, i);
    b.position.set(x, y, z); b.rotation.y = a;
    fixed.add(b);
    for (let k = 0, per = Math.max(1, Math.round(len / (T.wallSolid * 1.6))); k < per; k++) {
      const s = ((k + 0.5) / per - 0.5) * len;
      solid.push({ x: cx + x + Math.cos(a) * s, z: cz + z - Math.sin(a) * s, r: T.wallSolid, kind: 'wall', built: true, y: baseY + y - 1, height: T.wallH + 1 });
    }
  }
  for (const ga of GATES) for (const side of [-1, 1]) {
    const a = ga + (side * (GATE + 2.4)) / WALL_R;
    stand(Math.sin(a) * WALL_R, Math.cos(a) * WALL_R, (K) => T.tower(K), a + Math.PI);
  }

  // the roads: a ring round the waystone, the two ring roads, and the four roads out to the gates
  // (the north one stops at the hall's door)
  const roadMat = cached(`road${T.road}`, () => new THREE.MeshStandardMaterial({ color: T.road, roughness: 1 }));
  const circle = (R) => Array.from({ length: 96 }, (_, i) => [Math.sin((i / 96) * Math.PI * 2) * R, Math.cos((i / 96) * Math.PI * 2) * R]);
  const line = (x0, z0, x1, z1) => { const k = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 4); return Array.from({ length: k + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / k, z0 + ((z1 - z0) * i) / k]); };
  const roads = [ribbon(circle(13.5), 8, at, true), ...ROADS.map((R) => ribbon(circle(R), ROAD_W, at, true))];
  for (const [dx, dz, end] of [[0, 1, WALL_R + 6], [1, 0, WALL_R + 6], [-1, 0, WALL_R + 6], [0, -1, HALL_AT - sz]]) roads.push(ribbon(line(dx * 16, dz * 16, dx * end, dz * end), ROAD_W, at, false, 0.11)); // a hair over the rings they cross, so the crossings never flicker
  for (const geoR of roads) { const m = new THREE.Mesh(geoR, roadMat); m.receiveShadow = true; fixed.add(m); }

  mergeStill(fixed, { cell: 70 });
  for (const m of fixed.children) m.castShadow = m.material !== roadMat;

  // a few of the town's own people, standing about by the roads (built when you come near)
  const race = Object.keys(RACES).find((id) => RACES[id].home === place.home);
  const folk = [];
  if (race) {
    for (let i = 0; i < 7; i++) {
      const a = 0.5 + i * 0.9, R = i % 2 ? ROADS[0] + 4 : 20 + i;
      const x = Math.sin(a) * R, z = Math.cos(a) * R, form = i % 3 ? 'monster' : 'humanoid';
      const b = lazyCharacter(() => buildCharacter({ race, form, stage: i % 3, look: {} }), bodyHeight(race, form));
      b.position.set(x, at(x, z), z); b.rotation.y = a + 2 + i;
      g.add(b); folk.push(b);
      solid.push({ x: cx + x, z: cz + z, r: 0.5, kind: 'wall', height: 2 });
    }
  }
  return { ...centre, solid, update(t) { centre.update(t); for (const b of folk) if (isShown(b)) animateCharacter(b, t, 0); } };
}
