// Detailed stone plates and glowing rune seams for the Giants, as standalone geometries the detailed
// body attaches to bones (makeRaceBody({ attach: [...] })). Three detail levels: 'high', 'mid', 'low'.
//
// A plate is a thick shell lying on a curved patch of the body: an uneven outline, a bevelled and
// chipped rim, flat facets on its face like split rock, layered strata and speckle baked into the
// vertex colours. Around each plate runs a thin glowing seam (geometric lines, no writing), the
// "rune seam" in the lineage's glow colour. Lineage looks add ice crystals (Rimeborn), glowing cracks
// (Magmaborn), clear crystal plates (Crystalborn), moss and small leaves (Grovewarden) and ore veins
// (Ironvein).
import * as THREE from 'three';

export const STONE_LOD = {
  high: { rings: 9, around: 56 },
  mid: { rings: 4, around: 24 },
  low: { rings: 2, around: 10 },
};

function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
// smooth value noise in 3D
function noise3(x, y, z) {
  const xi = Math.floor(x); const yi = Math.floor(y); const zi = Math.floor(z);
  const xf = x - xi; const yf = y - yi; const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf); const v = yf * yf * (3 - 2 * yf); const w = zf * zf * (3 - 2 * zf);
  const L = (a, b, t) => a + (b - a) * t;
  const h = (i, j, k) => hash3(xi + i, yi + j, zi + k);
  return L(L(L(h(0, 0, 0), h(1, 0, 0), u), L(h(0, 1, 0), h(1, 1, 0), u), v),
    L(L(h(0, 0, 1), h(1, 0, 1), u), L(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
const fbm = (x, y, z) => noise3(x, y, z) * 0.55 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.15;

const cache = new Map();
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

// ---- The stone sheet: one painted square of stone per lineage, shared by every plate --------------
// Colour, normal and glow images (see stone-paint.mjs), painted once per lineage in a Web Worker. Until
// the sheet arrives the plates show their plain stone colour; then every material using it updates.
export const SHEET_M = 0.8; // metres of stone the sheet covers (for a 4 m Giant)
const sheets = new Map();
let worker = null; let jobs = 0; const waiting = new Map();
function startWorker() {
  if (worker !== null) return worker;
  try {
    worker = new Worker(new URL('./stone-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const done = waiting.get(e.data.id); waiting.delete(e.data.id); if (done) done(e.data); };
    worker.onerror = () => { worker = false; };
  } catch { worker = false; }
  return worker;
}
export function stoneSheet(o) {
  const key = [o.colour, o.edge, o.strata, o.speckle, o.veins, o.cracks, o.runes, o.facet, o.size, o.seed, o.moss, o.frost].join('|');
  if (sheets.has(key)) return sheets.get(key);
  const sheet = { key, map: null, normalMap: null, emissiveMap: null, materials: [] };
  const apply = (out) => {
    const tex = (data, srgb) => {
      const t = new THREE.DataTexture(data, out.size, out.size, THREE.RGBAFormat);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
      t.anisotropy = 4;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.needsUpdate = true;
      return t;
    };
    sheet.map = tex(out.albedo, true); sheet.normalMap = tex(out.normal, false); sheet.emissiveMap = tex(out.glow, true);
    for (const m of sheet.materials) dress(m, sheet);
    return sheet;
  };
  const w = typeof Worker !== 'undefined' ? startWorker() : false;
  if (w) {
    const id = ++jobs;
    sheet.ready = new Promise((res) => waiting.set(id, (out) => res(apply(out))));
    w.postMessage({ id, opts: o });
  } else {
    sheet.ready = import('./stone-paint.mjs').then(({ paintStone }) => apply(paintStone(o)));
  }
  sheets.set(key, sheet);
  return sheet;
}
function dress(m, sheet) {
  m.map = sheet.map; m.normalMap = sheet.normalMap; m.emissiveMap = sheet.emissiveMap;
  m.color.set('#ffffff');
  m.emissive.set(m.userData.glowHex);
  m.emissiveIntensity = m.userData.glow;
  m.needsUpdate = true;
}

/*
 A plate: a thick, gently domed shell with a split-rock outline and a chamfered rim, lying on a curved
 patch of the body. Its face takes its detail from the lineage's stone sheet (uv), so the mesh stays
 light. opts:
   size       [w, h] of the plate in metres (across and along the limb)
   curve      [cu, cv] how strongly it wraps round the body (1 / radius of the limb)
   thick      thickness in metres
   edge       rim colour (hex) for the underside
   seed       variation (outline, dome tilt, which patch of the sheet it shows)
   lod        'high' | 'mid' | 'low'
 Returns { plate, seam }; the seam is light leaking from under the rim.
*/
export function stonePlate(opts = {}) {
  const o = { size: [0.3, 0.24], curve: [3, 1.5], thick: 0.035, edge: '#5a554e', seed: 1, lod: 'high', ...opts };
  const key = JSON.stringify(o);
  if (cache.has(key)) return cache.get(key);
  const { rings: RINGS, around: AROUND } = STONE_LOD[o.lod] || STONE_LOD.high;
  const [W, Hh] = o.size;
  const [cu, cv] = o.curve;
  const rnd = (i, k) => hash3(i * 1.37 + o.seed * 3.1, k * 2.11, o.seed * 0.7 + k);

  // the outline: a split-rock polygon of 7 to 10 corners
  const corners = 7 + Math.floor(rnd(1, 1) * 4);
  const pts = Array.from({ length: corners }, (_, i) => {
    const a = ((i + 0.6 * (rnd(i, 3) - 0.5)) / corners) * Math.PI * 2; const r = 0.86 + rnd(i, 2) * 0.2;
    return [Math.cos(a) * r, Math.sin(a) * r, a];
  });
  const edgeR = (th) => {
    const dx = Math.cos(th); const dy = Math.sin(th);
    for (let i = 0; i < corners; i++) {
      const p0 = pts[i]; const p1 = pts[(i + 1) % corners];
      const ex = p1[0] - p0[0]; const ey = p1[1] - p0[1];
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-9) continue;
      const r = (p0[0] * ey - p0[1] * ex) / den;
      const s = Math.abs(ex) > Math.abs(ey) ? (dx * r - p0[0]) / ex : (dy * r - p0[1]) / ey;
      if (r > 0 && s >= -1e-6 && s <= 1 + 1e-6) return r;
    }
    return 1;
  };
  // the dome: highest a little off centre, then a chamfer down to the rim
  const tiltU = (rnd(5, 5) - 0.5) * 0.3; const tiltV = (rnd(6, 6) - 0.5) * 0.3;
  const prof = (rho) => (rho < 0.8 ? 1 - 0.18 * rho * rho : (1 - 0.18 * 0.64) * (1 - smooth(0.8, 1.0, rho) * 0.62));
  const offU = rnd(7, 7) * 0.5; const offV = rnd(8, 8) * 0.5; const rot = rnd(9, 9) * Math.PI * 2;

  const N = new THREE.Vector3();
  const onPatch = (x, y, lift, out) => {
    const ax = x * cu; const ay = y * cv;
    N.set(Math.sin(ax), Math.sin(ay) * Math.cos(ax), Math.cos(ax) * Math.cos(ay));
    const px = cu > 1e-6 ? Math.sin(ax) / cu : x;
    const py = cv > 1e-6 ? Math.sin(ay) / cv : y;
    const pz = (cu > 1e-6 ? (Math.cos(ax) - 1) / cu : 0) + (cv > 1e-6 ? (Math.cos(ay) - 1) / cv : 0);
    out.set(px + N.x * lift, py + N.y * lift, pz + N.z * lift);
    return out;
  };
  const pos = []; const uv = []; const idx = [];
  const tmp = new THREE.Vector3();
  const cr = Math.cos(rot); const sr = Math.sin(rot);
  const uvOf = (x, y) => {
    const a = x / SHEET_M; const b = y / SHEET_M;
    uv.push(offU + a * cr - b * sr, offV + a * sr + b * cr);
  };
  const grid = [];
  for (let i = 0; i <= RINGS; i++) {
    const rho = 1 - Math.pow(1 - i / RINGS, 1.5);
    const row = [];
    if (i === 0) {
      // one shared centre point (a ring of duplicates there spoils the shading)
      onPatch(0, 0, o.thick * prof(0), tmp);
      const c0 = pos.length / 3; pos.push(tmp.x, tmp.y, tmp.z); uvOf(0, 0);
      grid.push(new Array(AROUND).fill(c0));
      continue;
    }
    for (let j = 0; j < AROUND; j++) {
      const th = (j / AROUND) * Math.PI * 2;
      const er = edgeR(th);
      const u = Math.cos(th) * rho * er; const v = Math.sin(th) * rho * er;
      const x = u * W / 2; const y = v * Hh / 2;
      onPatch(x, y, o.thick * (prof(rho) + (tiltU * u + tiltV * v) * (1 - rho * 0.5)), tmp);
      row.push(pos.length / 3); pos.push(tmp.x, tmp.y, tmp.z); uvOf(x, y);
    }
    grid.push(row);
  }
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < AROUND; j++) {
    const a = grid[i][j]; const b = grid[i][(j + 1) % AROUND];
    const d = grid[i + 1][j]; const e = grid[i + 1][(j + 1) % AROUND];
    if (i === 0) idx.push(a, d, e); else idx.push(a, d, b, b, d, e);
  }
  // the skirt down into the body, so the plate looks solid from the side
  const top = grid[RINGS]; const under = [];
  for (let j = 0; j < AROUND; j++) {
    const th = (j / AROUND) * Math.PI * 2; const er = edgeR(th) * 0.985;
    const x = Math.cos(th) * er * W / 2; const y = Math.sin(th) * er * Hh / 2;
    onPatch(x, y, -o.thick * 0.3, tmp);
    under.push(pos.length / 3); pos.push(tmp.x, tmp.y, tmp.z); uvOf(x * 1.02, y * 1.02);
  }
  for (let j = 0; j < AROUND; j++) {
    const a = top[j]; const b = top[(j + 1) % AROUND]; const d = under[j]; const e = under[(j + 1) % AROUND];
    idx.push(a, d, b, b, d, e);
  }
  const plate = new THREE.BufferGeometry();
  plate.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  plate.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  plate.setIndex(idx);
  plate.computeVertexNormals();
  plate.computeTangents();
  plate.userData.curve = [cu, cv];

  // the seam: light leaking out from under the rim, a thin band standing round the plate's foot
  const sp = []; const si = [];
  for (let j = 0; j <= AROUND; j++) {
    const th = (j / AROUND) * Math.PI * 2; const er = edgeR(th) * 1.012;
    for (const lift of [-o.thick * 0.15, o.thick * 0.18]) {
      onPatch(Math.cos(th) * er * W / 2, Math.sin(th) * er * Hh / 2, lift, tmp);
      sp.push(tmp.x, tmp.y, tmp.z);
    }
    if (j < AROUND) { const a = j * 2; si.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const seam = new THREE.BufferGeometry();
  seam.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
  seam.setIndex(si);
  seam.computeVertexNormals();

  const out = { plate, seam };
  cache.set(key, out);
  return out;
}

// Crystals clustered on a plate (Rimeborn ice edges, Crystalborn shards, rank-100 knuckle crystals)
export function crystalCluster({ count = 5, size = 0.03, spread = 0.08, seed = 1, lod = 'high' } = {}) {
  const sides = lod === 'low' ? 4 : 6;
  const parts = [];
  for (let i = 0; i < count; i++) {
    const h = size * (1.6 + hash3(i, seed, 1) * 2.2);
    const w = size * (0.35 + hash3(i, seed, 2) * 0.3);
    const g = new THREE.CylinderGeometry(0, w, h, sides, 1).toNonIndexed();
    g.translate(0, h / 2, 0);
    g.rotateX((hash3(i, seed, 3) - 0.5) * 0.9);
    g.rotateZ((hash3(i, seed, 4) - 0.5) * 0.9);
    g.translate((hash3(i, seed, 5) - 0.5) * spread, 0, (hash3(i, seed, 6) - 0.5) * spread);
    parts.push(g);
  }
  const total = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  let at = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, at); at += g.attributes.position.array.length; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// Small moss pads and leaves for the Grovewarden's seams (plants only)
export function mossPatch({ count = 9, spread = 0.1, seed = 1, lod = 'high' } = {}) {
  const parts = [];
  const seg = lod === 'low' ? 4 : 8;
  for (let i = 0; i < count; i++) {
    const r = spread * (0.12 + hash3(i, seed, 7) * 0.15);
    const g = new THREE.SphereGeometry(r, seg, Math.max(3, seg / 2), 0, Math.PI * 2, 0, Math.PI / 2).toNonIndexed();
    g.scale(1, 0.35, 1);
    g.translate((hash3(i, seed, 8) - 0.5) * spread, 0, (hash3(i, seed, 9) - 0.5) * spread);
    parts.push(g);
  }
  const total = parts.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(total * 3);
  let at = 0;
  for (const g of parts) { pos.set(g.attributes.position.array, at); at += g.attributes.position.array.length; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const mats = new Map();
const once = (key, make) => { if (!mats.has(key)) mats.set(key, make()); return mats.get(key); };
// Stone (or clear crystal) painted from the lineage's sheet. `glow` lights cracks and rune grooves
// in the lineage's glow colour, brighter with rank (0 = dark). Plain stone colour until the sheet is in.
export const stoneMat = (sheet, crystal, plateHex, glowHex, glow) => once(`stone${sheet.key}${crystal ? 'c' : ''}${glowHex}${glow}`, () => {
  const m = crystal
    ? new THREE.MeshPhysicalMaterial({ color: plateHex, roughness: 0.15, transmission: 0.35, thickness: 0.04, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.08 })
    : new THREE.MeshStandardMaterial({ color: plateHex, roughness: 0.82, metalness: 0.03 });
  m.userData.glowHex = glowHex; m.userData.glow = glow;
  sheet.materials.push(m);
  if (sheet.map) dress(m, sheet);
  return m;
});
export const seamMat = (hex, strength = 1.2) => once(`seam${hex}${strength}`, () => new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: strength, roughness: 0.4, side: THREE.DoubleSide }));
export const iceMat = () => once('ice', () => new THREE.MeshPhysicalMaterial({ color: '#d8f2ff', roughness: 0.05, transmission: 0.7, thickness: 0.03, ior: 1.31, emissive: '#2a6a8a', emissiveIntensity: 0.25 }));
export const mossMat = (hex) => once(`moss${hex}`, () => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.95 }));

// Where the plates go on a Giant, by rank. Bone names follow the detailed body; sizes are shares of
// the body height H. Shoulders and forearms from the start; shins at rank 2 (level 50); a mantle
// across the upper back at rank 5 (level 200); the full suit of their own stone at rank 6 (level 500).
const PLACES = [
  { bone: 'shoulder', sides: true, size: [0.075, 0.06], curve: [14, 8], thick: 0.012, from: 0 },
  { bone: 'upperArm', sides: true, size: [0.05, 0.07], curve: [22, 3], thick: 0.009, from: 2 },
  { bone: 'forearm', sides: true, size: [0.045, 0.08], curve: [24, 3], thick: 0.009, from: 0 },
  { bone: 'shin', sides: true, size: [0.05, 0.09], curve: [20, 2], thick: 0.01, from: 1 },
  { bone: 'thigh', sides: true, size: [0.06, 0.08], curve: [16, 2], thick: 0.01, from: 4 },
  { bone: 'spine', sides: false, size: [0.16, 0.12], curve: [7, 4], thick: 0.014, from: 3 },
  { bone: 'chest', sides: false, size: [0.14, 0.1], curve: [8, 3], thick: 0.012, from: 5 },
];

export function giantPlateParts(L, stage = 0, H = 4, lod = 'high') {
  const parts = [];
  const crystal = !!L.crystalPlates;
  const thickBy = 1 + Math.min(stage, 5) * 0.08;
  const sheet = stoneSheet({
    colour: L.plate, edge: shade(L.plate, 0.62), strata: L.crest === 'slate', speckle: !crystal && !L.ice,
    veins: L.veins || '', moss: L.moss || '', frost: !!L.ice, cracks: L.cracks ? 1 : 0, runes: 1, facet: crystal ? 7 : L.crest === 'slate' ? 9 : 11,
    size: lod === 'high' ? 512 : lod === 'mid' ? 256 : 64, seed: 3 + [...L.id || 'x'].reduce((a, ch) => a + ch.charCodeAt(0), 0) % 97,
  });
  // cracks always glow; rune grooves only from rank 2, brighter each rank after
  const glow = L.cracks ? 1.6 + stage * 0.3 : stage >= 2 ? 0.5 + stage * 0.35 : 0;
  const mat = stoneMat(sheet, crystal, L.plate, L.glow, glow);
  PLACES.filter((p) => stage >= p.from).forEach((p, i) => {
    for (const side of p.sides ? [-1, 1] : [0]) {
      // both sides share a plate; the left one is the mirror image
      const seed = i * 7 + 3;
      const { plate, seam } = stonePlate({
        size: [p.size[0] * H, p.size[1] * H], curve: [p.curve[0] / H, p.curve[1] / H],
        thick: p.thick * H * thickBy, edge: shade(L.plate, 0.6), seed, lod,
      });
      const at = { bone: p.bone, side, mirror: side < 0 };
      parts.push({ ...at, geometry: plate, material: mat, under: 'body' });
      parts.push({ ...at, geometry: seam, material: seamMat(L.glow, 0.8 + stage * 0.25), under: 'body', glow: true });
      const lift = p.thick * H * thickBy;
      // Rimeborn: a few ice crystals grown from the plate's rim (their moss and frost are painted)
      if (L.ice && lod !== 'low') parts.push({ ...at, geometry: onRim(crystalCluster({ size: 0.0045 * H, spread: 0.003 * H, count: 3, seed, lod }), p, H, lift * 0.3, seed, 3), material: iceMat(), under: 'body' });
    }
  });
  if (stage >= 3 && lod !== 'low') {
    // rank 100: small crystals on the knuckles, in the glow colour
    for (const side of [-1, 1]) parts.push({ bone: 'hand', side, mirror: side < 0, geometry: crystalCluster({ count: 4, size: 0.004 * H, spread: 0.02 * H, seed: 40 + side, lod }), material: seamMat(L.glow, 1.4), glow: true });
  }
  parts.ready = sheet.ready; // resolves once the painted stone is on the plates
  return parts;
}

// Copies a small cluster round a plate's rim, standing out along the plate's face (+Z)
// Copies a small cluster round a plate's rim, sitting on the curved body and leaning out from it
function onRim(g, place, H, lift, seed, n) {
  const cu = place.curve[0] / H; const cv = place.curve[1] / H;
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n + 0.15 + hash3(i, seed, 2) * 0.12) * Math.PI * 2;
    const x = Math.cos(a) * place.size[0] * H * 0.36; const y = Math.sin(a) * place.size[1] * H * 0.36;
    const ax = x * cu; const ay = y * cv;
    const c = g.clone();
    c.rotateY(hash3(i, seed, 3) * 6.28);
    c.rotateX(Math.PI / 2 - ay - Math.sin(a) * 0.5);
    c.rotateY(ax + Math.cos(a) * 0.5);
    const z = (Math.cos(ax) - 1) / cu + (Math.cos(ay) - 1) / cv;
    c.translate(Math.sin(ax) / cu, Math.sin(ay) / cv, z + lift);
    out.push(c.index ? c.toNonIndexed() : c);
  }
  const total = out.reduce((s, x) => s + x.attributes.position.array.length, 0);
  const pos = new Float32Array(total); let at = 0;
  for (const x of out) { pos.set(x.attributes.position.array, at); at += x.attributes.position.array.length; }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  m.computeVertexNormals();
  return m;
}

const shade = (hex, k) => `#${new THREE.Color(hex).multiplyScalar(k).getHexString()}`;
