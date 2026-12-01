// Detailed horns and horn crests for the Kagari, as standalone geometries that the detailed body
// attaches to a bone (makeRaceBody({ attach: [{ bone, geometry, material, under }] })).
// Each horn is one mesh at three detail levels: 'high' (close up), 'mid' and 'low' (far away).
//
// What makes it read as real horn at close range:
//   - a keeled, slightly flattened cross-section (not a round cone), turning a little as it grows
//   - raised growth rings near the base, closer together toward the root, worn smooth toward the tip
//   - fine lengthwise grain (shallow grooves), stronger on the outer curve
//   - a burr (a rough collar) where it meets the skin, and a polished, glassy tip
//   - colour baked per vertex: darker in the ring grooves and grain, lighter on the worn ridges,
//     blending into the lineage's glow colour over the last stretch (glowing from rank 4)
import * as THREE from 'three';

export const HORN_LOD = {
  high: { seg: 64, rad: 28 },
  mid: { seg: 24, rad: 12 },
  low: { seg: 8, rad: 6 },
};

// a small, repeatable hash noise, so the same horn looks the same every time it is built
function hash(n) {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
}
function noise1(x) {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
}

const cache = new Map();

/*
 opts:
   len, radius        length and base radius in metres
   curve, sweep       how much it bends (radians spread along it) and leans back at the base
   twist              how far the cross-section turns from base to tip (radians)
   flat               0..0.5, how flattened side to side
   keel               0..0.3, a ridge along the front edge
   rings              number of growth rings (0 = none)
   ringDepth          how high the rings stand (share of the radius)
   grain              0..1 lengthwise grooves
   jagged             stepped notches along it (the Stormhorn)
   burr               0..1 the rough collar at the base
   base, tip, glow    colours (hex); glow '' = no glow blend
   glowFrom           0..1 where the glow blend begins
   seed               variation between the left and right horn
   lod                'high' | 'mid' | 'low'
*/
export function hornGeometry(opts = {}) {
  const o = {
    len: 0.12, radius: 0.016, curve: 0.5, sweep: 0.6, twist: 0.25, flat: 0.18, keel: 0.12,
    rings: 6, ringDepth: 0.06, grain: 0.6, jagged: false, burr: 0.6,
    base: '#1a1618', tip: '#3a3236', glow: '', glowFrom: 0.78, seed: 1, lod: 'high', ...opts,
  };
  const key = JSON.stringify(o);
  if (cache.has(key)) return cache.get(key);
  const { seg: SEG, rad: RAD } = HORN_LOD[o.lod] || HORN_LOD.high;
  const detail = o.lod === 'high' ? 1 : o.lod === 'mid' ? 0.5 : 0;

  // the spine of the horn: leans back by `sweep`, bends by `curve`, with a slight sideways drift
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const k = i / 8;
    const a = o.sweep * k + o.curve * k * k;
    const side = Math.sin(k * Math.PI) * 0.04 * (hash(o.seed) - 0.5);
    pts.push(new THREE.Vector3(side * o.len, Math.cos(a) * o.len * k, -Math.sin(a) * o.len * k));
  }
  const path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const frames = path.computeFrenetFrames(SEG, false);

  const baseC = new THREE.Color(o.base);
  const tipC = new THREE.Color(o.tip);
  const glowC = o.glow ? new THREE.Color(o.glow) : null;
  const pos = [];
  const col = [];
  const idx = [];
  const c = new THREE.Color();
  for (let s = 0; s <= SEG; s++) {
    const k = s / SEG;
    const p = path.getPointAt(k);
    const N = frames.normals[s];
    const B = frames.binormals[s];
    // taper: full at the base, a gentle belly, then a sharp point
    let r = o.radius * Math.pow(1 - k, 0.8) * (1 + 0.06 * Math.sin(k * Math.PI));
    r = Math.max(r, o.radius * 0.015);
    // the burr: a rough collar over the first few percent
    // (a smooth swelling, so its edge never looks torn)
    let burr = 0;
    if (k < 0.08) burr = o.burr * 0.1 * Math.sin((k / 0.08) * Math.PI);
    // growth rings: closer together near the root, fading out toward the tip
    let ring = 0;
    let ringShade = 0;
    if (o.rings > 0 && detail > 0) {
      const t = Math.pow(k / 0.72, 0.75) * o.rings; // spacing widens toward the tip
      const f = t - Math.floor(t);
      const fade = Math.max(0, 1 - k / 0.72);
      const bump = Math.exp(-Math.pow((f - 0.5) / 0.12, 2)); // a raised ridge
      const groove = Math.exp(-Math.pow((f - 0.08) / 0.05, 2)); // the dark line before it
      ring = (bump * o.ringDepth - groove * o.ringDepth * 0.6) * fade;
      ringShade = groove * fade;
    }
    // stepped notches (Stormhorn)
    let notch = 0;
    if (o.jagged) {
      const f = (k * 7) % 1;
      notch = (f < 0.15 ? -0.14 : 0.04) * (1 - k * 0.6);
    }
    const twist = o.twist * k;
    for (let j = 0; j <= RAD; j++) {
      const a = (j / RAD) * Math.PI * 2 + twist;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      // keeled, flattened cross-section: a ridge where cos(a) = 1 (the front edge)
      const keel = o.keel * Math.pow(Math.max(0, ca), 6);
      // lengthwise grain, stronger on the outer (back) curve
      const grain = detail > 0
        ? o.grain * 0.025 * (noise1(a * 9 + o.seed * 3) - 0.5) * (1 + Math.max(0, -ca)) * (0.4 + k * 0.6)
        : 0;
      const rr = r * (1 + burr * (0.85 + 0.3 * noise1(a * 4 + o.seed)) + ring + notch + keel + grain);
      const x = ca * rr;
      const y = sa * rr * (1 - o.flat);
      pos.push(p.x + N.x * x + B.x * y, p.y + N.y * x + B.y * y, p.z + N.z * x + B.z * y);
      // colour: base to tip, darker in grooves and grain, a worn highlight on the ridges
      c.copy(baseC).lerp(tipC, Math.pow(k, 1.6));
      const shade = 1 - ringShade * 0.45 - Math.max(0, -grain / (0.025 * Math.max(o.grain, 0.01))) * 0.12 + (ring > 0 ? ring / Math.max(o.ringDepth, 1e-3) * 0.12 : 0);
      c.multiplyScalar(Math.max(0.4, shade));
      if (glowC && k > o.glowFrom) c.lerp(glowC, Math.pow((k - o.glowFrom) / (1 - o.glowFrom), 1.4));
      col.push(c.r, c.g, c.b);
    }
  }
  for (let s = 0; s < SEG; s++) {
    for (let j = 0; j < RAD; j++) {
      const a = s * (RAD + 1) + j;
      const b = a + RAD + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  // close the base so it never shows a hole if the skin around it is thin
  const center = pos.length / 3;
  const p0 = path.getPointAt(0);
  pos.push(p0.x, p0.y - o.radius * 0.1, p0.z);
  col.push(baseC.r, baseC.g, baseC.b);
  for (let j = 0; j < RAD; j++) idx.push(center, j, j + 1);

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // the root sits a little inside the skin, so no edge shows where horn meets head
  g.translate(0, -o.radius * 0.45, 0);
  g.userData.path = path;
  g.userData.sink = o.radius * 0.45;
  g.userData.lod = o.lod;
  cache.set(key, g);
  return g;
}

// One material for every horn: the colour lives in the vertices. A clear-coat gives the polished
// sheen of real horn; the tip glow is a separate small emissive part, so this stays shared.
let hornMaterial = null;
export function hornMat() {
  if (!hornMaterial) {
    hornMaterial = new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.42, metalness: 0.0, clearcoat: 0.6, clearcoatRoughness: 0.35, sheen: 0.2,
    });
  }
  return hornMaterial;
}

// The Kagari's horns for a lineage (data/lineages.mjs `horns`) at a class rank (0-5), as attach
// entries for the detailed body: [{ bone: 'head', geometry, material, position, rotation, under }].
// `r` is the head radius in metres.
export function kagariHornParts(L, stage = 0, r = 0.11, lod = 'high') {
  const h = L.horns;
  const grow = 1 + Math.min(stage, 5) * 0.14;
  const glow = stage >= 3 ? L.glow : '';
  const parts = [];
  const sides = h.count === 1 ? [0] : [-1, 1];
  for (const side of sides) {
    const geometry = hornGeometry({
      len: r * h.len * grow, radius: r * 0.14 * h.thick * (stage >= 4 ? 1.12 : 1),
      curve: h.curve, sweep: h.sweep, twist: side * 0.3, jagged: !!h.jagged,
      rings: 3 + stage * 2, base: L.horn, tip: lighten(L.horn, 0.25), glow, seed: side + 2, lod,
    });
    const brow = h.from === 'brow';
    const x = side === 0 ? r * 0.14 : side * r * (brow ? 0.3 : 0.48) * (0.8 + h.spread * 0.5);
    const position = [x, r * (brow ? 0.6 : 0.56), r * (brow ? 0.56 : 0.36)];
    const rotation = [0.3, 0, side === 0 ? -0.08 : side * -(0.18 + h.spread * 0.4)];
    parts.push({ bone: 'head', geometry, material: hornMat(), under: 'helm-horns', position, rotation });
    const path = geometry.userData.path;
    const sink = geometry.userData.sink;
    // from rank 4 the tip glows: a thin emissive sleeve over the last stretch
    if (glow && !h.crystal) {
      parts.push({ bone: 'head', under: 'helm-horns', position, rotation, glow: true,
        geometry: tipSleeve(path, sink, r * 0.14 * h.thick, 0.86, lod), material: glowMat(L.glow, 0.8 + stage * 0.25) });
    }
    // Stormhorn: a sparking crystal on each tip
    if (h.crystal) {
      parts.push({ bone: 'head', under: 'helm-horns', position, rotation, glow: true,
        geometry: crystalTip(path, sink, r * 0.05, lod), material: glowMat(L.glow, 1 + stage * 0.2) });
    }
  }
  return parts;
}

// The horn crest that takes the place of ears: a short swept blade of horn.
export function crestParts(L, r = 0.11, lod = 'high') {
  return [-1, 1].map((side) => ({
    bone: 'head', under: 'helm',
    geometry: hornGeometry({ len: r * 0.62, radius: r * 0.19, curve: -0.35, sweep: 0.2, flat: 0.4, keel: 0.2, rings: 3, ringDepth: 0.03, burr: 0.3, base: L.horn, tip: lighten(L.horn, 0.2), glow: L.glow, glowFrom: 0.85, seed: side + 7, lod }),
    material: hornMat(),
    position: [side * r * 0.9, -r * 0.04, r * 0.14],
    rotation: [-1.45, side * 0.12, 0],
  }));
}

const glowCache = new Map();
export function glowMat(hex, strength) {
  const key = `${hex}|${strength.toFixed(2)}`;
  if (!glowCache.has(key)) glowCache.set(key, new THREE.MeshStandardMaterial({ color: hex, emissive: hex, emissiveIntensity: strength, roughness: 0.25, transparent: true, opacity: 0.92 }));
  return glowCache.get(key);
}

// A thin glowing sleeve hugging the horn from `from` (0..1 along it) to the tip
function tipSleeve(path, sink, radius, from, lod) {
  const pts = [];
  for (let i = 0; i <= 8; i++) pts.push(path.getPointAt(from + (1 - from) * (i / 8)));
  const curve = new THREE.CatmullRomCurve3(pts);
  const seg = lod === 'low' ? 4 : 12;
  const g = new THREE.TubeGeometry(curve, seg, 1, lod === 'low' ? 4 : 10, false);
  // taper the tube to the horn's own taper, a hair larger so it sits on the surface
  const p = g.attributes.position;
  const tmp = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const ring = Math.floor(i / ((lod === 'low' ? 4 : 10) + 1));
    const k = from + (1 - from) * (ring / seg);
    const c = curve.getPointAt(ring / seg);
    tmp.fromBufferAttribute(p, i).sub(c);
    tmp.setLength(radius * Math.pow(1 - k, 0.8) * 1.08 + radius * 0.01);
    p.setXYZ(i, c.x + tmp.x, c.y + tmp.y, c.z + tmp.z);
  }
  g.translate(0, -sink, 0);
  g.computeVertexNormals();
  return g;
}

// A long six-sided crystal set on the horn's tip, pointing on along it
function crystalTip(path, sink, size, lod) {
  const g = new THREE.CylinderGeometry(0, size, size * 3.2, lod === 'low' ? 4 : 6, 1);
  g.translate(0, size * 1.6, 0);
  const base = new THREE.CylinderGeometry(size, size * 0.6, size * 0.8, lod === 'low' ? 4 : 6, 1);
  base.translate(0, -size * 0.4, 0);
  const merged = mergeTwo(g, base);
  const end = path.getPointAt(0.97);
  const dir = path.getTangentAt(0.97);
  merged.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
  merged.translate(end.x, end.y - sink, end.z);
  merged.computeVertexNormals();
  return merged;
}

function mergeTwo(a, b) {
  const A = a.toNonIndexed();
  const B = b.toNonIndexed();
  const pos = new Float32Array(A.attributes.position.count * 3 + B.attributes.position.count * 3);
  pos.set(A.attributes.position.array, 0);
  pos.set(B.attributes.position.array, A.attributes.position.array.length);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return g;
}

function lighten(hex, amount) {
  return `#${new THREE.Color(hex).lerp(new THREE.Color('#d8ccc0'), amount).getHexString()}`;
}
