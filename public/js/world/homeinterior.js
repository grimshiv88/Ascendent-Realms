// Inside a home in a great city (your family's house, or one you own): built from its plan in
// data/homes.mjs, at the size of the race who lives there, far off the map like the shops' insides
// (interiors.js), and answering for the ground while you are in it. It has every room of its plan
// with its furniture, stairs to the upper floor, doors between the rooms that swing open as you
// come to them, windows with curtains, lamps that light, and your own bed to sleep in.
import * as THREE from 'three';
import { onLayer, flatPlane } from './depthlayer.js';
import { GlowLight } from './lightpool.js';
import { DEPTHS_X } from '../data/world-layout.mjs';
import { mergeStill } from './merge.js';
import { furnitureKit } from './furniture.js';
import { plasterTex, normalFromCanvas, blotUnder, edgeBand, curtainGeo, roundBoxGeo } from './finish.js';
import { homePlan, homeStandAt, homeRoofAt, homeRoomAt, footprint, PIECES, BEDS, SEATS, WALL_T } from '../data/homes.mjs';
import { seeded } from '../data/birth.mjs';

const OX = DEPTHS_X + 150000, OZ = 0; // (the same place as the shops' insides: only one is ever built)
const MAX_LIGHTS = 14;

function canvasTex(size, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
// the floor of a house: boards, tiles, parquet or marble, in its own colours
function floorTex(kind, wood, R) {
  return canvasTex(256, (g, S) => {
    if (kind === 'marble') {
      g.fillStyle = '#e6e2da'; g.fillRect(0, 0, S, S);
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { g.fillStyle = (i + j) % 2 ? '#d8d2c6' : '#efebe4'; g.fillRect(i * S / 2 + 1, j * S / 2 + 1, S / 2 - 2, S / 2 - 2); }
      // soft veins drifting across each slab, a darker thread inside a pale haze
      for (let k = 0; k < 7; k++) {
        const x0 = R() * S, y0 = R() * S, a = R() * Math.PI, len = 60 + R() * 120, bend = (R() - 0.5) * 50;
        const x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len, mx = (x0 + x1) / 2 - Math.sin(a) * bend, my = (y0 + y1) / 2 + Math.cos(a) * bend;
        for (const [wd, al] of [[5, 0.04], [1.6, 0.1], [0.7, 0.16]]) { g.strokeStyle = `rgba(120,108,98,${al})`; g.lineWidth = wd; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx, my, x1, y1); g.stroke(); }
      }
      g.strokeStyle = 'rgba(150,140,128,0.5)'; g.lineWidth = 1.2; g.strokeRect(1, 1, S / 2 - 2, S / 2 - 2); g.strokeRect(S / 2 + 1, S / 2 + 1, S / 2 - 2, S / 2 - 2); // (the joints between slabs)
      g.fillStyle = '#7a5a3a'; g.save(); g.translate(S / 2, S / 2); g.rotate(Math.PI / 4); g.fillRect(-10, -10, 20, 20); g.restore();
      return;
    }
    if (kind === 'tiles') {
      g.fillStyle = '#6a3a28'; g.fillRect(0, 0, S, S);
      const n = 4, t = S / n;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 150 + Math.floor(R() * 40); g.fillStyle = `rgb(${v},${Math.floor(v * 0.55)},${Math.floor(v * 0.38)})`; g.fillRect(i * t + 2, j * t + 2, t - 4, t - 4); }
      return;
    }
    const base = new THREE.Color(wood);
    const col = (k) => `#${base.clone().multiplyScalar(k).getHexString()}`;
    g.fillStyle = col(0.6); g.fillRect(0, 0, S, S);
    if (kind === 'parquet') {
      // herringbone blocks
      const b = S / 8;
      for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { g.fillStyle = col(0.85 + R() * 0.3); if ((i + j) % 2) g.fillRect(i * b + 1, j * b + 1, b - 2, b * 0.48); else g.fillRect(i * b + 1, j * b + 1, b * 0.48, b - 2); }
      return;
    }
    // long boards, their ends staggered, with a little grain
    const rows = 6, h = S / rows;
    for (let r = 0; r < rows; r++) {
      let x = -R() * S * 0.5;
      while (x < S) { const w = S * (0.35 + R() * 0.4); g.fillStyle = col(0.82 + R() * 0.3); g.fillRect(x + 1, r * h + 1, w - 2, h - 2); for (let k = 0; k < 3; k++) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x + 4, r * h + 4 + k * (h / 3), w - 8, 1); } x += w; }
    }
  });
}
// the hall's ceiling two floors up: a painted pattern of eight-pointed stars in a border
function ceilingTex(c1, c2) {
  return canvasTex(256, (g, S) => {
    g.fillStyle = '#efe6d4'; g.fillRect(0, 0, S, S);
    g.strokeStyle = c1; g.lineWidth = 10; g.strokeRect(8, 8, S - 16, S - 16);
    g.strokeStyle = '#c8a040'; g.lineWidth = 3; g.strokeRect(22, 22, S - 44, S - 44);
    g.save(); g.translate(S / 2, S / 2);
    for (const [r, col] of [[70, c2], [46, c1], [24, '#c8a040']]) { g.fillStyle = col; for (let k = 0; k < 2; k++) { g.rotate(Math.PI / 4); g.fillRect(-r, -r, r * 2, r * 2); } }
    g.restore();
  });
}

// `shop`: { id, name, x, z, home: { grade, race, form, seed, role } }
export function buildHome(shop) {
  const h = shop.home;
  const plan = homePlan({ grade: h.grade, scale: h.scale, seed: h.seed, role: h.role });
  const { W, D, scale: s, look } = plan;
  const R = seeded(`homeparts:${h.seed}`);
  const g = new THREE.Group();
  g.position.set(OX, 0, OZ);
  const into = new THREE.Group(); // (the still parts, joined into a few meshes at the end)
  g.add(into);
  const solid = [], seats = [], beds = [], lights = [], swings = [], spots = [];
  const mats = [], texs = [];
  const kit = furnitureKit({ ...look, grand: plan.grade === 'noble' });
  const mat = (color, extra = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra }); mats.push(m); return m; };
  const block = (x, z, r, y = 0, height = 3, extra = null) => solid.push({ x: OX + x, z: OZ + z, r, y, kind: 'wall', height, ...extra });
  const box = (w, hh, d, m, x, y, z, ry = 0) => { const geo = new THREE.BoxGeometry(w, hh, d); if (m.map) geo.userData.laid = m === plasterM || m === underM ? 1.6 * s : 0.6; const o = new THREE.Mesh(geo, m); o.position.set(x, y + hh / 2, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; into.add(o); return o; };

  const PL = plasterTex();
  const plasterM = mat(look.plaster, { map: PL.map, normalMap: PL.normal, normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.92, envMapIntensity: 0.25 });
  const trimM = kit.mats.dark;
  const woodM = kit.mats.wood;
  const fT = floorTex(look.floor, look.wood.wood, R), fN = normalFromCanvas(fT.image, look.floor === 'marble' ? 0.6 : 2.2); texs.push(fT, fN);
  // (the joints between the boards and tiles sink in the light; polished marble and boards shine)
  const floorM = mat('#ffffff', { map: fT, normalMap: fN, normalScale: new THREE.Vector2(0.6, 0.6), roughness: look.floor === 'marble' ? 0.22 : look.floor === 'tiles' ? 0.7 : 0.45, envMapIntensity: 0.7 });
  const underM = plan.grade === 'dump' ? mat('#5a4a38') : mat('#f0e9dc', { map: plasterTex().map, normalMap: plasterTex().normal, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.95 });
  const beamM = kit.mats.dark;
  const glassM = mat('#cfe6f4', { emissive: '#a8d0f0', emissiveIntensity: 0.55, roughness: 0.1 });
  const curtainM = new THREE.MeshPhysicalMaterial({ color: look.cloth2, roughness: 0.9, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color(look.cloth2).lerp(new THREE.Color('#ffffff'), 0.4), side: THREE.DoubleSide }); mats.push(curtainM);
  const outerT = 0.3 * Math.max(1, s);

  // ---------- the floors, the ceilings and the slabs between the storeys ----------
  const levels = plan.levels;
  const storey = (i) => (levels[i + 1] ? levels[i + 1].y - levels[i].y : levels[i].ceil);
  levels.forEach((L, i) => {
    for (const [x0, x1, z0, z1] of L.floor) {
      const f = new THREE.Mesh(flatPlane(x1 - x0, z1 - z0), onLayer(floorM, 1));
      f.position.set((x0 + x1) / 2, L.y + 0.01, (z0 + z1) / 2);
      f.receiveShadow = true;
      // (the boards keep their size whatever the room's: about 2 m of floor to the picture)
      const uv = f.geometry.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * (x1 - x0) / (2 * s), uv.getY(k) * (z1 - z0) / (2 * s));
      into.add(f);
      // the slab under an upper floor, which is the ceiling of the room below, with its beams
      if (i > 0) {
        box(x1 - x0, 0.2 * s, z1 - z0, underM, (x0 + x1) / 2, L.y - 0.2 * s, (z0 + z1) / 2);
        const span = x1 - x0 > z1 - z0;
        if (plan.grade !== 'noble') for (let k = (span ? x0 : z0) + 1.2 * s; k < (span ? x1 : z1) - 0.4 * s; k += 1.6 * s) {
          if (span) box(0.16 * s, 0.18 * s, z1 - z0, beamM, k, L.y - 0.38 * s, (z0 + z1) / 2);
          else box(x1 - x0, 0.18 * s, 0.16 * s, beamM, (x0 + x1) / 2, L.y - 0.38 * s, k);
        }
      }
    }
  });
  // the ceiling over the top floor (and over the open hall, a painted one)
  {
    const top = levels[levels.length - 1];
    const c = new THREE.Mesh(new THREE.PlaneGeometry(W, D), underM);
    c.geometry.userData.laid = 1.6 * s;
    c.rotation.x = Math.PI / 2; c.position.set(0, top.y + top.ceil, D / 2); into.add(c);
    if (plan.void) {
      const v = plan.void, ct = ceilingTex(look.cloth, look.cloth2); texs.push(ct);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(v.x1 - v.x0, v.z1 - v.z0), mat('#ffffff', { map: ct }));
      p.rotation.x = Math.PI / 2; p.position.set((v.x0 + v.x1) / 2, v.top - 0.01, (v.z0 + v.z1) / 2); into.add(p);
      // a moulding round its edge
      for (const [w, d, x, z] of [[v.x1 - v.x0, 0.2 * s, (v.x0 + v.x1) / 2, v.z0 + 0.1 * s], [v.x1 - v.x0, 0.2 * s, (v.x0 + v.x1) / 2, v.z1 - 0.1 * s], [0.2 * s, v.z1 - v.z0, v.x0 + 0.1 * s, (v.z0 + v.z1) / 2], [0.2 * s, v.z1 - v.z0, v.x1 - 0.1 * s, (v.z0 + v.z1) / 2]]) box(w, 0.16 * s, d, mat('#c8a040', { metalness: 0.6, roughness: 0.4 }), x, v.top - 0.17 * s, z);
    }
  }

  // ---------- the walls ----------
  // a wall from (x0, z0) to (x1, z1), from height y, hh high, `t` thick, with doorways (`gaps`, each
  // [from, to] along it) as tall as `doorH`; `solidToo`: lay its colliders too
  // `faces`: the sides (-1, 1) that face into a room, dressed with skirting, panelling, a cornice
  // and the soft shade where they meet the floor and the ceiling
  const panelled = plan.grade !== 'dump', fine = plan.grade === 'noble';
  const plainM = mat(plan.grade === 'dump' ? '#5a4a38' : '#efe8da', { roughness: 0.6 });
  function dress(x0, z0, ux, uz, a, b, y, hh, t, side, ry) {
    const nx = -uz * side, nz = ux * side, len = b - a, m = (a + b) / 2;
    const li = levels.findIndex((L) => Math.abs(L.y - y) < 1e-6);
    hh = li < 0 ? hh : storey(li) - (levels[li + 1] ? 0.2 * s : 0); // (up to the ceiling, under the slab over it)
    const at = (out, along = m) => [x0 + ux * along + nx * (t / 2 + out), z0 + uz * along + nz * (t / 2 + out)];
    // the skirting board, with a rounded top moulding
    { const [px, pz] = at(0.012 * s); box(len, 0.14 * s, 0.024 * s, trimM, px, y, pz, ry); }
    { const [px, pz] = at(0.022 * s); box(len, 0.025 * s, 0.02 * s, trimM, px, y + 0.13 * s, pz, ry); }
    if (panelled && len > 0.3 * s) {
      // wainscot to a chair rail: raised panels in frames, the wood of the house
      const top = (fine ? 1.05 : 0.9) * s;
      { const [px, pz] = at(0.008 * s); box(len, top - 0.16 * s, 0.016 * s, kit.mats.wood, px, y + 0.16 * s, pz, ry); }
      { const [px, pz] = at(0.025 * s); box(len, 0.05 * s, 0.034 * s, trimM, px, y + top - 0.03 * s, pz, ry); }
      { const [px, pz] = at(0.03 * s); box(len, 0.018 * s, 0.03 * s, trimM, px, y + top + 0.02 * s, pz, ry); }
      const pw = 0.62 * s, n = Math.max(1, Math.floor((len - 0.1 * s) / pw)), gap = (len - n * pw) / (n + 1);
      for (let k = 0; k < n; k++) {
        const c = a + gap * (k + 1) + pw * (k + 0.5), ph = top - 0.38 * s, py = y + 0.24 * s;
        const [px, pz] = at(0.018 * s, c);
        box(pw - 0.1 * s, ph, 0.02 * s, trimM, px, py, pz, ry); // the frame
        const [qx, qz] = at(0.03 * s, c);
        box(pw - 0.2 * s, ph - 0.1 * s, 0.014 * s, kit.mats.wood, qx, py + 0.05 * s, qz, ry); // the raised field
      }
    }
    // the cornice under the ceiling: a stepped plaster moulding (gilt-edged in a manor)
    if (panelled) {
      { const [px, pz] = at(0.03 * s); box(len, 0.1 * s, 0.06 * s, plainM, px, y + hh - 0.1 * s, pz, ry); }
      { const [px, pz] = at(0.07 * s); box(len, 0.05 * s, 0.06 * s, plainM, px, y + hh - 0.05 * s, pz, ry); }
      if (fine) { const [px, pz] = at(0.062 * s); box(len, 0.012 * s, 0.012 * s, mat('#c8a040', { metalness: 0.7, roughness: 0.35 }), px, y + hh - 0.11 * s, pz, ry); }
    }
    // the soft dark where the wall meets the floor (on both) and the ceiling
    const [ex0, ez0] = at(0, a), [ex1, ez1] = at(0, b);
    edgeBand(into, ex0, ez0, ex1, ez1, y, [nx, nz], 0.4 * s, 'floor');
    edgeBand(into, ex0, ez0, ex1, ez1, y, [nx, nz], 0.35 * s, 'wall', (panelled ? 0.046 : 0.004) * s);
    edgeBand(into, ex0, ez0, ex1, ez1, y + hh, [nx, nz], 0.35 * s, 'ceil');
  }
  function wall(x0, z0, x1, z1, y, hh, t, gaps, doorH, faces = [-1, 1], plaster = plasterM) {
    const len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len, ry = Math.atan2(-uz, ux);
    const cuts = [[0, 0], ...[...gaps].sort((a, b) => a[0] - b[0]), [len, len]];
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i][1], b = cuts[i + 1][0];
      if (b - a < 0.02) continue;
      const m = (a + b) / 2;
      box(b - a, hh, t, plaster, x0 + ux * m, y, z0 + uz * m, ry);
      // its faces into the rooms: skirting, panelling, cornice and shade
      for (const side of faces) dress(x0, z0, ux, uz, a, b, y, hh, t, side, ry);
      const step = 0.45 * s;
      for (let q = a + step / 2; q < b; q += step) block(x0 + ux * q, z0 + uz * q, Math.max(t / 2 + 0.06 * s, 0.18 * s), y, hh);
    }
    for (const [a, b] of gaps) {
      const m = (a + b) / 2, cx = x0 + ux * m, cz = z0 + uz * m;
      if (hh - doorH > 0.02) box(b - a + 0.02, hh - doorH, t, plaster, cx, y + doorH, cz, ry);
      // the doorway's frame: a post each side and a head
      for (const e of [a, b]) box(0.1 * s, doorH, t + 0.06 * s, trimM, x0 + ux * e, y, z0 + uz * e, ry);
      box(b - a + 0.2 * s, 0.1 * s, t + 0.06 * s, trimM, cx, y + doorH - 0.05 * s, cz, ry);
    }
    return { ux, uz, ry, len };
  }
  // a door in a doorway, hinged at its `a` end, that swings open while you are near it
  const leafM = kit.mats.wood, knobM = mat('#c8a040', { metalness: 0.8, roughness: 0.35 });
  function doorLeaf(x0, z0, ux, uz, a, b, y, doorH, t) {
    const w = b - a - 0.04 * s;
    const hinge = new THREE.Group();
    hinge.position.set(x0 + ux * (a + 0.02 * s), y, z0 + uz * (a + 0.02 * s));
    hinge.rotation.y = Math.atan2(-uz, ux);
    const leaf = new THREE.Mesh(roundBoxGeo(w, doorH - 0.04 * s, 0.05 * s, 0.008 * s, 1, 0.6), leafM);
    leaf.position.set(w / 2, (doorH - 0.04 * s) / 2, 0);
    hinge.add(leaf);
    // two raised panels each side, and a brass knob both sides
    for (const side of [-1, 1]) {
      for (const py of [0.25, 0.62]) { const p = new THREE.Mesh(roundBoxGeo(w * 0.7, doorH * 0.28, 0.024 * s, 0.01 * s, 1, 0.6), trimM); p.position.set(w / 2, doorH * py, side * 0.03 * s); hinge.add(p); }
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.04 * s, 8, 6), knobM); k.position.set(w - 0.1 * s, doorH * 0.47, side * 0.05 * s); hinge.add(k);
    }
    hinge.userData.moves = true;
    g.add(hinge);
    const mx = x0 + ux * (a + b) / 2, mz = z0 + uz * (a + b) / 2;
    swings.push({ hinge, x: mx, z: mz, y, open: 0, base: hinge.rotation.y, side: 1 });
    void t;
  }
  // a window on an outer wall's inner face: a lit pane in a frame, a sill, and curtains each side
  function windowAt(x, y, z, ry, w, hh) {
    const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = ry; into.add(o);
    const add = (geo, m, px, py, pz) => { const q = new THREE.Mesh(geo, m); q.position.set(px, py, pz); o.add(q); return q; };
    add(new THREE.BoxGeometry(w, hh, 0.02 * s), glassM, 0, hh / 2, 0.01 * s);
    for (const px of [-w / 2, 0, w / 2]) add(new THREE.BoxGeometry(0.07 * s, hh, 0.06 * s), trimM, px, hh / 2, 0.03 * s);
    for (const py of [0, hh / 2, hh]) add(new THREE.BoxGeometry(w + 0.07 * s, 0.07 * s, 0.06 * s), trimM, 0, py, 0.03 * s);
    add(new THREE.BoxGeometry(w + 0.3 * s, 0.06 * s, 0.18 * s), trimM, 0, -0.03 * s, 0.09 * s);
    // curtains in soft pleats from rings on a brass pole, each tied back to its side
    const ch = hh + 0.55 * s, cw = 0.55 * s;
    for (const side of [-1, 1]) {
      const c = add(curtainGeo(cw, ch, 4, 0.035 * s, plan.grade === 'dump' ? 0 : 0.6), curtainM, side * (w / 2 + 0.06 * s), hh + 0.38 * s, 0.13 * s);
      c.scale.x = -side; // (gathered towards the outside)
      if (plan.grade !== 'dump') add(new THREE.TorusGeometry(0.035 * s, 0.008 * s, 5, 12), knobM, side * (w / 2 + 0.28 * s), hh + 0.38 * s - ch * 0.6, 0.16 * s);
    }
    add(new THREE.CylinderGeometry(0.02 * s, 0.02 * s, w + 1.3 * s, 8), knobM, 0, hh + 0.4 * s, 0.13 * s).rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) add(new THREE.SphereGeometry(0.035 * s, 10, 8), knobM, side * (w / 2 + 0.65 * s), hh + 0.4 * s, 0.13 * s); // its finials
  }
  const tall = (q) => PIECES[q.kind][4] === 'wall' || (PIECES[q.kind][3] && PIECES[q.kind][2] > 1.0);
  // the outer walls of each storey (the front door in the ground floor's), with their windows
  const door = plan.door;
  levels.forEach((L, i) => {
    const hh = storey(i);
    const edges = [
      { x0: -W / 2, z0: 0, x1: W / 2, z1: 0, n: [0, 1], gaps: i === 0 ? [[W / 2 + door.x - door.w / 2, W / 2 + door.x + door.w / 2]] : [] },
      { x0: W / 2, z0: D, x1: -W / 2, z1: D, n: [0, -1], gaps: [] },
      { x0: -W / 2, z0: D, x1: -W / 2, z1: 0, n: [1, 0], gaps: [] },
      { x0: W / 2, z0: 0, x1: W / 2, z1: D, n: [-1, 0], gaps: [] },
    ];
    for (const e of edges) {
      // (the outer walls stand outside the rooms: the house's rect is the rooms' inner face)
      const ox = -e.n[0] * outerT / 2, oz = -e.n[1] * outerT / 2;
      const ext = outerT; // (and reach past the corners to close them)
      const ux = Math.sign(e.x1 - e.x0), uz = Math.sign(e.z1 - e.z0);
      // (the face that looks into the house: the side whose normal is the edge's inward one)
      const inSide = -uz * e.n[0] + ux * e.n[1] > 0 ? 1 : -1;
      wall(e.x0 + ox - ux * ext, e.z0 + oz - uz * ext, e.x1 + ox + ux * ext, e.z1 + oz + uz * ext, L.y, hh + (i === levels.length - 1 ? 0.02 : 0), outerT,
        e.gaps.map(([a, b]) => [a + ext, b + ext]), door.h, [inSide]);
      // windows along it, wherever nothing tall stands against it and no inner wall meets it
      const len = Math.hypot(e.x1 - e.x0, e.z1 - e.z0), every = 2.6 * s, wh = Math.min(1.5 * s, hh * 0.45), wy = L.y + Math.min(0.95 * s, hh - wh - 0.4 * s);
      for (let a = every * 0.75; a < len - every * 0.5; a += every) {
        const x = e.x0 + ux * a, z = e.z0 + uz * a;
        if (e.gaps.some(([g0, g1]) => a > g0 - 0.9 * s && a < g1 + 0.9 * s)) continue;
        if (L.walls.some((w) => Math.hypot(w.x0 - x, w.z0 - z) < 1.1 * s || Math.hypot(w.x1 - x, w.z1 - z) < 1.1 * s)) continue;
        const busy = L.items.some((q) => tall(q) && (() => { const [a0, a1, b0, b1] = footprint(q); return x > a0 - 0.75 * s && x < a1 + 0.75 * s && z > b0 - 0.75 * s && z < b1 + 0.75 * s; })());
        if (busy) continue;
        windowAt(x + e.n[0] * 0.005, wy, z + e.n[1] * 0.005, Math.atan2(e.n[0], e.n[1]), 0.9 * s, wh);
      }
    }
    // the walls between the rooms, with a door in each doorway
    for (const w of L.walls) {
      const t = WALL_T * s, dh = Math.min(door.h, hh - 0.3 * s);
      const { ux, uz } = wall(w.x0, w.z0, w.x1, w.z1, L.y, hh, t, w.gaps, dh);
      for (const [a, b] of w.gaps) doorLeaf(w.x0, w.z0, ux, uz, a, b, L.y, dh, t);
    }
  });
  // the front door: double for a manor; it opens inwards while you are near it
  {
    const t = outerT, dz = -t / 2;
    if (door.double) { doorLeaf(door.x - door.w / 2, dz, 1, 0, 0, door.w / 2, 0, door.h, t); const r = swings.length; doorLeaf(door.x + door.w / 2, dz, -1, 0, 0, door.w / 2, 0, door.h, t); swings[r].side = -1; }
    else doorLeaf(door.x - door.w / 2, dz, 1, 0, 0, door.w, 0, door.h, t);
    // a mat inside the door
    const m = new THREE.Mesh(flatPlane(door.w * 0.9, 0.7 * s), onLayer(mat('#6a5a3a', { roughness: 1 }), 2)); m.position.set(door.x, 0.015, 0.5 * s); into.add(m);
  }

  // ---------- the stairs, the rails round the open floors ----------
  const railM = kit.mats.dark, runnerM = kit.mats.cloth;
  for (const st of plan.stairs) {
    const n = 16, up = st.y1 > st.y0, lo = Math.min(st.y0, st.y1), hi = Math.max(st.y0, st.y1), run = (st.z1 - st.z0) / n, w = st.x1 - st.x0, cx = (st.x0 + st.x1) / 2;
    for (let k = 0; k < n; k++) {
      const top = lo + ((k + 1) / n) * (hi - lo);
      const z = up ? st.z0 + (k + 0.5) * run : st.z1 - (k + 0.5) * run;
      // (each step is solid down to the floor, no gaps under it: plaster below, a wooden tread on top)
      box(w, top - lo - 0.05 * s, run + 0.01, plasterM, cx, lo, z);
      box(w, 0.05 * s, run + 0.01, woodM, cx, top - 0.05 * s, z);
      box(w + 0.02 * s, 0.03 * s, run * 0.95, trimM, cx, top - 0.03 * s, z + (up ? 1 : -1) * run * 0.03); // its nosing
      if (plan.grade === 'noble') {
        // a runner up the middle, over each tread and down its riser, held by a brass stair rod
        const rise = (hi - lo) / n, front = z - (up ? 1 : -1) * (run / 2 + 0.006 * s);
        box(w * 0.7, 0.008 * s, run, runnerM, cx, top, z);
        box(w * 0.7, rise, 0.01 * s, runnerM, cx, top - rise + 0.008 * s, front);
        const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008 * s, 0.008 * s, w * 0.78, 6), knobM); rod.rotation.z = Math.PI / 2; rod.position.set(cx, top - rise + 0.02 * s, front - (up ? 1 : -1) * 0.012 * s); into.add(rod);
      }
    }
    // its stringers and banisters along each side, and colliders where its side is higher than a step
    for (const sx of [st.x0, st.x1]) {
      for (let k = 0; k <= n; k += 2) {
        const zz = up ? st.z0 + k * run : st.z1 - k * run, yy = lo + (k / n) * (hi - lo);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * s, 0.03 * s, 0.9 * s, 6), railM); post.position.set(sx, yy + 0.45 * s, zz); into.add(post);
      }
      const len = Math.hypot(st.z1 - st.z0, hi - lo);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07 * s, 0.07 * s, len), railM);
      rail.position.set(sx, (lo + hi) / 2 + 0.9 * s, (st.z0 + st.z1) / 2);
      rail.rotation.x = (up ? -1 : 1) * Math.atan2(hi - lo, st.z1 - st.z0);
      into.add(rail);
      for (let zz = st.z0 + 0.2 * s; zz < st.z1; zz += 0.4 * s) {
        const k = (zz - st.z0) / (st.z1 - st.z0), here = lo + (up ? k : 1 - k) * (hi - lo);
        if (here > 0.45 * s) block(sx, zz, 0.16 * s, lo, here - lo); // (the stair's side: you climb on at its foot, not up its flank)
        block(sx, zz, 0.12 * s, here, 0.95 * s, { rail: true }); // the banister, along the stair
      }
    }
    // under the high end, a little cupboard door in its plastered flank, framed in wood
    {
      const endZ = up ? st.z1 + 0.012 : st.z0 - 0.012, ry = up ? 0 : Math.PI, dw = Math.min(w * 0.6, 0.8 * s), dh = Math.min((hi - lo) * 0.55, 1.6 * s);
      const pz = endZ + (up ? 1 : -1) * 0.01 * s;
      box(dw, dh, 0.03 * s, leafM, cx, lo, pz, ry);
      box(dw + 0.12 * s, 0.06 * s, 0.05 * s, trimM, cx, lo + dh, pz, ry);
      for (const e of [-1, 1]) box(0.06 * s, dh, 0.05 * s, trimM, cx + e * (dw / 2 + 0.03 * s), lo, pz, ry);
      const k = new THREE.Mesh(new THREE.SphereGeometry(0.035 * s, 8, 6), knobM); k.position.set(cx + dw * 0.35, lo + dh * 0.5, pz + (up ? 1 : -1) * 0.03 * s); into.add(k);
    }
    // the top of the stair: the end that is high is walked off onto the landing
    const highZ = up ? st.z1 : st.z0, lowZ = up ? st.z0 : st.z1;
    for (let x = st.x0 + 0.2 * s; x < st.x1; x += 0.4 * s) block(x, highZ + (up ? -0.1 : 0.1) * s, 0.16 * s, lo, hi - lo - 0.45 * s);
    void lowZ;
  }
  for (const r of plan.rails) {
    const len = Math.hypot(r.x1 - r.x0, r.z1 - r.z0), ux = (r.x1 - r.x0) / len, uz = (r.z1 - r.z0) / len, ry = Math.atan2(-uz, ux), mx = (r.x0 + r.x1) / 2, mz = (r.z0 + r.z1) / 2;
    box(len, 0.08 * s, 0.1 * s, railM, mx, r.y + 0.92 * s, mz, ry);
    box(len, 0.06 * s, 0.08 * s, railM, mx, r.y + 0.05 * s, mz, ry);
    for (let a = 0; a <= len; a += 0.16 * s) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * s, 0.022 * s, 0.85 * s, 6), railM); b.position.set(r.x0 + ux * a, r.y + 0.5 * s, r.z0 + uz * a); into.add(b); }
    for (let a = 0.15 * s; a < len; a += 0.35 * s) block(r.x0 + ux * a, r.z0 + uz * a, 0.16 * s, r.y, 1.0 * s, { rail: true });
    // the slab's edge under the rail, faced in the trim wood
    box(len, 0.22 * s, 0.06 * s, trimM, mx, r.y - 0.22 * s, mz, ry);
  }

  // ---------- the furniture ----------
  const lightWant = [];
  levels.forEach((L, li) => {
    const ceil = storey(li) - (levels[li + 1] ? 0.2 * s : 0);
    for (const q of L.items) {
      const made = kit.build(q, ceil);
      if (!made) continue;
      const kind = PIECES[q.kind];
      const lift = kind[4] === 'wall' ? (q.y ?? 1.5 * s) : 0;
      made.group.position.set(q.x, L.y + lift, q.z);
      made.group.rotation.y = q.rot;
      into.add(made.group);
      // the soft shade on the floor under and round a piece that stands on it
      if (!kind[4] && !/^rug|runner/.test(q.kind)) blotUnder(into, q.x, L.y, q.z, kind[0] * s, kind[1] * s, q.rot);
      const fx = Math.sin(q.rot), fz = Math.cos(q.rot);
      if (made.light) {
        const lx = q.x + fx * (made.light.z || 0) * s, lz = q.z + fz * (made.light.z || 0) * s;
        lightWant.push({ x: lx, y: L.y + lift + made.light.y * s, z: lz, power: made.light.power * s, reach: made.light.reach * s, fire: !!made.light.fire, rank: kind[4] === 'ceiling' ? 2 : made.light.fire ? 1 : 0 });
      }
      if (kind[3]) {
        // solid: circles over its footprint, as tall as it is
        const [x0, x1, z0, z1] = footprint(q), w = x1 - x0, d = z1 - z0, r = Math.min(w, d) / 2, long = w > d;
        const n = Math.max(1, Math.round((long ? w : d) / (r * 1.4)));
        for (let k = 0; k < n; k++) {
          const t = n === 1 ? 0.5 : k / (n - 1), x = long ? x0 + r + t * (w - 2 * r) : (x0 + x1) / 2, z = long ? (z0 + z1) / 2 : z0 + r + t * (d - 2 * r);
          block(x, z, Math.max(0.12 * s, r * 0.92), L.y, Math.max(0.5 * s, kind[2] * s));
        }
      }
      if (made.seat) {
        const n = made.seat.wide ? Math.max(2, Math.round(made.seat.wide / 0.62)) : 1;
        for (let k = 0; k < n; k++) {
          const off = n === 1 ? 0 : (k / (n - 1) - 0.5) * made.seat.wide * s;
          // (the seat's height is told the way world.js sits a body: its feet at y + 0.5 - its height x 0.27)
          seats.push({ x: OX + q.x + fz * off + fx * 0.05 * s, z: OZ + q.z - fx * off + fz * 0.05 * s, y: L.y + SEATS[q.kind] * s - 0.5, floor: L.y, heading: q.rot });
        }
      }
      if (made.bed && BEDS.has(q.kind)) {
        const mine = q === plan.bed;
        // you lie along it, your head on its pillow (its back end) and your feet towards its foot
        const half = (made.bed.len / 2) * s;
        beds.push({ mine, x: OX + q.x, z: OZ + q.z, y: L.y, top: L.y + made.bed.y * s, rot: q.rot, half, kind: q.kind,
          lie: { x: OX + q.x + fx * (half - 0.15 * s), y: L.y + made.bed.y * s + 0.14 * s, z: OZ + q.z + fz * (half - 0.15 * s), heading: q.rot - Math.PI / 2 } });
      }
    }
  });
  // the lamps that light: the ceiling lamps first, then the fires, then the rest, up to MAX_LIGHTS
  lightWant.sort((a, b) => b.rank - a.rank);
  for (const l of lightWant.slice(0, MAX_LIGHTS)) {
    const gl = new GlowLight(l.fire ? '#ff9a50' : '#ffc878', l.power, l.reach, 1.4);
    gl.position.set(l.x, l.y, l.z);
    g.add(gl);
    lights.push({ gl, base: l.power, fire: l.fire });
  }
  // a soft daylight from the windows, so no corner is pitch dark
  const fill = new GlowLight('#cfe0ff', 10 * s, Math.max(W, D) * 1.2, 1.2);
  fill.position.set(0, levels[0].y + storey(0) * 0.8, D / 2);
  g.add(fill);

  into.userData.camBlocks = true;
  mergeStill(into);

  // ---------- where you stand, the camera, and the way out ----------
  const sample = (x, z, out = {}) => {
    out.h = homeStandAt(plan, x - OX, z - OZ, lastY);
    out.water = -1e6; out.region = 'indoors'; out.look = null; out.isle = null; out.forest = 0; out.wet = 0; out.lake = 0; out.coast = 0; out.ice = 0;
    return out;
  };
  let lastY = 0;
  const exit = { x: OX + door.x, z: OZ + 0.25 * s };
  const start = { x: OX + door.x, z: OZ + 1.6 * s, heading: 0 };
  // (each room keeps the camera in while you are on its floor: below the floor over it)
  const nooks = levels.flatMap((Lv, i) => Lv.rooms.map((r) => ({ ...r, x0: OX + r.x0, x1: OX + r.x1, z0: OZ + r.z0, z1: OZ + r.z1, y: Lv.y, top: levels[i + 1]?.y ?? Infinity })));
  const pad = 0.25 * s;
  let lastT = null;
  return {
    kind: 'home', home: true, camPad: 0.55 * s, plan, group: g, solid, seats, rooms: [], nooks, spots, counter: null, exit, start, beds, bedrooms: [],
    sample,
    standAt: (x, z, fromY) => { lastY = fromY; return homeStandAt(plan, x - OX, z - OZ, fromY); },
    floorAt: (x, z, fromY = 0) => homeStandAt(plan, x - OX, z - OZ, fromY),
    roofAt: (x, z, y = 0) => homeRoofAt(plan, x - OX, z - OZ, y) - 0.15 * s,
    // the room you are in, for the corner of the screen
    roomAt: (p) => homeRoomAt(plan, p.x - OX, p.z - OZ, p.y),
    clampCam(v) { v.x = OX + Math.max(-W / 2 + pad, Math.min(W / 2 - pad, v.x - OX)); v.z = OZ + Math.max(pad, Math.min(D - pad, v.z - OZ)); return v; },
    clampPos(v) { v.x = OX + Math.max(-W / 2 + pad, Math.min(W / 2 - pad, v.x - OX)); v.z = OZ + Math.max(0.05 * s, Math.min(D - pad, v.z - OZ)); return v; },
    upstairs: (p) => p.y > plan.up - 0.9 * s && plan.up > 0,
    order() {},
    flushOrders() {},
    update(t, you) {
      const dt = lastT === null ? 0 : Math.min(0.1, t - lastT);
      lastT = t;
      // the doors swing open as you come to them (and shut behind you)
      for (const d of swings) {
        const near = you && Math.abs(you.y - d.y) < 1.5 * s && Math.hypot(you.x - OX - d.x, you.z - OZ - d.z) < 1.7 * s;
        const want = near ? 1.45 : 0;
        if (Math.abs(want - d.open) < 0.002) continue;
        d.open += (want - d.open) * (1 - Math.exp(-dt * 8));
        d.hinge.rotation.y = d.base - d.side * d.open;
      }
      // the fires flicker
      for (const l of lights) if (l.fire) l.gl.intensity = l.base * (0.85 + Math.sin(t * 11) * 0.08 + Math.sin(t * 6.3) * 0.07);
    },
    dispose() { g.traverse((o) => { o.geometry?.dispose(); }); for (const m of mats) m.dispose(); for (const t2 of texs) t2.dispose(); kit.dispose(); },
  };
}
