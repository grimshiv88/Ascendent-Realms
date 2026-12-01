// The whole world as 3D land, streamed in around the player at real scale (1 unit = 1 metre).
// Near the player the ground is detailed and has trees, rocks and grass; further away it gets
// coarser; a low-detail "horizon" covers everything out to about 24 km so mountains show far off.
import * as THREE from 'three';
import { flatDisc } from './depthlayer.js';
import { sample, rememberHeight, vnoise, SEA_LEVEL, lakesWithLevels, isFrozen, LAKE_DRAWN, VOLCANOES, toWorld, cityFloorAt } from '../data/world-layout.mjs';
import { scenery, hideInstance, BREAKABLE, setSceneryQuality } from './scenery.js';
import { freezeStill } from './merge.js';
import { createRivers } from './rivers.js';
import { createWaterfalls } from './waterfalls.js';
import { WIND } from './trees.js';

export const CHUNK = 256;                 // metres per terrain tile
// (these change with the graphics quality; see quality.js)
let LODS = [[2, 64], [4, 32], [7, 16], [11, 8]]; // [tile distance up to, grid segments]
let VEG_RANGE = 3;                      // tiles with trees and rocks
let GRASS_RANGE = 1;                    // tiles with grass
const UV_SCALE = 7;                       // metres per repeat of the ground detail texture
const UV_WRAP = UV_SCALE * 1024;          // keeps texture coordinates small far from the centre
const FAR_SIZE = 48000;                  // the horizon (distant forests are drawn into its colours)
const FAR_SEGS = 240;
const FAR_RECENTRE = 4000;

// ---------- ground colours ----------

const C = (hex) => new THREE.Color(hex);
const PAL = {
  grass: C('#5a7a32'), grass2: C('#71903c'), forestFloor: C('#3c5426'), canopy: C('#2c4420'),
  dirt: C('#6e5a3e'), rock: C('#6c675e'), darkRock: C('#3d3833'), ash: C('#4a4440'),
  snow: C('#e9eef3'), sand: C('#cdb88a'), seabed: C('#6a6450'), deep: C('#3c4a48'),
  clay: C('#a8764a'), clay2: C('#c69a68'), fae: C('#4f9a68'), fae2: C('#6fb08a'),
  mud: C('#4a4630'), moss: C('#566a32'), dune: C('#d8b678'), dune2: C('#c49a5e'),
  ice: C('#a9c9d8'), ice2: C('#d6e6ee'),
  tundra: C('#9aa08a'), darkFloor: C('#1f2a17'), gold: C('#a39a48'), gold2: C('#b8a457'),
  jungle: C('#3f8a2c'), heath: C('#7a7a52'), cinder: C('#2a2220'), lavaRock: C('#6a2412'),
  straw: C('#b59a52'), straw2: C('#a08a44'), redEarth: C('#9a5a36'),
};
// the volcanoes' black cinder cones, with no snow on them (they are too hot), and red rock round the craters
const VOLCANO_AT = VOLCANOES.map(([px, py]) => toWorld(px, py));
const tmpC = new THREE.Color();

function groundColor(s, ny, wx, wz, far, out) {
  const h = s.h;
  const n = vnoise(wx / 37, wz / 37);
  // a frozen lake: pale blue ice, with whiter patches of snow blown over it
  if (s.ice) return out.copy(PAL.ice).lerp(PAL.ice2, Math.max(0, n - 0.35) * 1.4);
  if (h < -0.4) {
    out.copy(PAL.seabed).lerp(PAL.deep, Math.min(1, -h / 30));
    return out;
  }
  switch (s.look) {
    case 'heart':
      if (s.biome === 'plains') out.copy(PAL.gold).lerp(PAL.gold2, n).lerp(PAL.grass2, 0.25);
      else if (s.biome === 'jungle') out.copy(PAL.jungle).lerp(PAL.grass2, n * 0.6);
      else if (s.biome === 'highland') out.copy(PAL.grass).lerp(PAL.heath, 0.4 + n * 0.4);
      else out.copy(PAL.grass).lerp(PAL.grass2, n);
      out.lerp(far ? PAL.canopy : PAL.forestFloor, Math.min(1, s.forest * (far ? 1.3 : 1.1)));
      if (s.dark) out.lerp(PAL.darkFloor, Math.min(1, s.dark * 0.8));
      if (h > 260) out.lerp(PAL.rock, Math.min(1, (h - 260) / 300));
      break;
    case 'peaks': {
      out.copy(PAL.darkRock).lerp(PAL.ash, n);
      if (h < 300) out.lerp(PAL.grass, (1 - h / 300) * 0.7);
      let vd = Infinity;
      for (const v of VOLCANO_AT) vd = Math.min(vd, Math.hypot(wx - v.x, wz - v.z));
      const hot = vd < 9000 ? 1 - vd / 9000 : 0;
      if (h > 1100) out.lerp(PAL.snow, Math.min(1, (h - 1100) / 250) * (1 - Math.min(1, hot * 2.5)));
      if (hot > 0) out.lerp(PAL.cinder, Math.min(0.85, hot * 1.6));
      if (vd < 480) out.lerp(PAL.lavaRock, Math.min(1, (480 - vd) / 200) * (0.5 + n * 0.4));
      break;
    }
    case 'warrens':
      out.copy(PAL.clay).lerp(PAL.clay2, 0.5 + Math.sin(h / 6) * 0.5);
      out.lerp(PAL.dirt, n * 0.3);
      break;
    case 'fae':
      out.copy(PAL.fae).lerp(PAL.fae2, n);
      out.lerp(PAL.canopy, s.forest * (far ? 0.8 : 0.4));
      break;
    case 'mire':
      out.copy(PAL.mud).lerp(PAL.moss, n * 0.8 + s.forest * 0.4);
      break;
    case 'frost':
      out.copy(PAL.snow).lerp(PAL.tundra, Math.max(0, n - 0.55) * 1.5);
      break;
    case 'sun':
      out.copy(PAL.dune).lerp(PAL.dune2, n);
      // the savannah: sun-bleached gold grass, with patches of red earth and greener hollows
      if (s.sav) {
        tmpC.copy(PAL.straw).lerp(PAL.straw2, n);
        if (n < 0.3) tmpC.lerp(PAL.redEarth, (0.3 - n) * 2.2);
        tmpC.lerp(PAL.grass2, s.forest * 0.6);
        out.lerp(tmpC, s.sav);
      }
      break;
    default:
      out.copy(PAL.sand);
  }
  // steep slopes are bare rock
  if (ny < 0.82 && s.look !== 'frost') out.lerp(s.look === 'warrens' ? PAL.clay : PAL.rock, Math.min(1, (0.82 - ny) * 4));
  if (ny < 0.75 && s.look === 'frost') out.lerp(PAL.rock, Math.min(1, (0.75 - ny) * 4));
  // beaches and river banks
  if (h < 2.6 && s.look !== 'mire') out.lerp(PAL.sand, Math.min(1, (2.6 - h) / 2));
  return out;
}

// ---------- textures made in code ----------

// Tileable noise, so the ground has fine detail up close without any downloaded images.
function tileNoise(size, period, seed) {
  const g = (ix, iy) => {
    const x = ((ix % period) + period) % period, y = ((iy % period) + period) % period;
    const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const fx = (x / size) * period, fy = (y / size) * period;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const u = fx - ix, v = fy - iy;
      const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v);
      const a = g(ix, iy), b = g(ix + 1, iy), c = g(ix, iy + 1), d = g(ix + 1, iy + 1);
      out[y * size + x] = a + (b - a) * su + (c - a) * sv + (a - b - c + d) * su * sv;
    }
  }
  return out;
}

function detailTextures() {
  const size = 512;
  const layers = [[4, 0.35], [16, 0.3], [64, 0.22], [128, 0.13]].map(([p, w], i) => [tileNoise(size, p, i + 1), w]);
  const height = new Float32Array(size * size);
  for (const [l, w] of layers) for (let i = 0; i < height.length; i++) height[i] += l[i] * w;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let i = 0; i < height.length; i++) {
    const v = Math.round(255 * (0.74 + height[i] * 0.3));
    img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = Math.round(v * 0.97); img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return { map, height, size };
}

// A tileable normal map for rippling water.
function waterNormals() {
  const size = 256;
  const a = tileNoise(size, 8, 11), b = tileNoise(size, 24, 12);
  const h = (x, y) => {
    const i = ((y + size) % size) * size + ((x + size) % size);
    return a[i] * 0.6 + b[i] * 0.4;
  };
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * 6, dy = (h(x, y + 1) - h(x, y - 1)) * 6;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      img.data[i] = (-dx / len * 0.5 + 0.5) * 255;
      img.data[i + 1] = (-dy / len * 0.5 + 0.5) * 255;
      img.data[i + 2] = (1 / len * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// The sea's surface, `size` across, lying on y = 0: rings of squares that grow wider away from the
// middle (it follows you about). One huge quad drew its depth so unevenly that the shore and any
// land just over the water flickered through it (see depthlayer.js). UVs as a plane of that size.
function seaGeometry(size) {
  const radii = [0];
  for (let r = 24; r < size * 0.71; r *= 1.3) radii.push(r);
  radii.push(size * 0.71);
  const SEG = 64, pos = [], uv = [], idx = [];
  for (let k = 0; k < radii.length; k++) {
    for (let i = 0; i <= SEG; i++) {
      const a = (i / SEG) * Math.PI * 2, x = Math.cos(a) * radii[k], z = Math.sin(a) * radii[k];
      pos.push(x, 0, z); uv.push(x / size + 0.5, 0.5 - z / size);
      if (k && i) { const p = (k - 1) * (SEG + 1) + i - 1, q = p + SEG + 1; idx.push(p, p + 1, q, p + 1, q + 1, q); } // (facing up)
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// ---------- one terrain tile ----------

const S = {};
// (a generator: it hands back control every few rows, so a tile can be built over several frames;
// see buildTile)
// how much the sea's waves wash up here (1 on a sea beach; 0 by rivers and lakes, which only lap)
const surfOf = (s) => (s && s.coast < 700 ? 1 - THREE.MathUtils.smoothstep(s.coast, 350, 700) : 0);

function* tileGeometrySteps(cx, cz, segs) {
  const step = CHUNK / segs;
  const ox = cx * CHUNK, oz = cz * CHUNK;
  const n = segs + 1;
  const b = n + 2; // with a border of one sample for smooth normals across tiles
  const hs = new Float32Array(b * b);
  const info = new Array(n * n);
  for (let j = -1; j <= n; j++) {
    for (let i = -1; i <= n; i++) {
      const wx = ox + i * step, wz = oz + j * step;
      const inner = i >= 0 && j >= 0 && i < n && j < n;
      const s = sample(wx, wz, inner ? {} : S);
      rememberHeight(wx, wz, s.h); // (for surfaceAt: the trees, grass and you stand on these points)
      // inside a great city's inner wall the land sinks out of sight: the city draws its own floors
      const city = cityFloorAt(wx, wz, 0.3);
      hs[(j + 1) * b + (i + 1)] = city ? city.flat - 2.5 : s.h;
      if (inner) info[j * n + i] = s;
    }
    if (j % 6 === 5) yield;
  }
  const skirtN = 4 * segs;
  const vCount = n * n + skirtN;
  const pos = new Float32Array(vCount * 3);
  const nor = new Float32Array(vCount * 3);
  const col = new Float32Array(vCount * 3);
  const uv = new Float32Array(vCount * 2);
  const surf = new Float32Array(vCount);
  const uo = (((ox % UV_WRAP) + UV_WRAP) % UV_WRAP) / UV_SCALE;
  const vo = (((oz % UV_WRAP) + UV_WRAP) % UV_WRAP) / UV_SCALE;
  const far = segs <= 16;
  const nv = new THREE.Vector3();
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const H = (di, dj) => hs[(j + 1 + dj) * b + (i + 1 + di)];
      nv.set(H(-1, 0) - H(1, 0), 2 * step, H(0, -1) - H(0, 1)).normalize();
      pos[k * 3] = i * step; pos[k * 3 + 1] = H(0, 0); pos[k * 3 + 2] = j * step;
      nor[k * 3] = nv.x; nor[k * 3 + 1] = nv.y; nor[k * 3 + 2] = nv.z;
      groundColor(info[k], nv.y, ox + i * step, oz + j * step, far, tmpC);
      col[k * 3] = tmpC.r; col[k * 3 + 1] = tmpC.g; col[k * 3 + 2] = tmpC.b;
      surf[k] = surfOf(info[k]);
      uv[k * 2] = uo + (i * step) / UV_SCALE; uv[k * 2 + 1] = vo + (j * step) / UV_SCALE;
    }
  }
  const idx = [];
  for (let j = 0; j < segs; j++) {
    for (let i = 0; i < segs; i++) {
      const a = j * n + i, b2 = a + 1, c = a + n, d = c + 1;
      idx.push(a, c, b2, b2, c, d);
    }
  }
  // Skirts: a strip hanging down around the edge hides cracks between tiles of different detail
  const ring = [];
  for (let i = 0; i < segs; i++) ring.push(i);
  for (let j = 0; j < segs; j++) ring.push(j * n + segs);
  for (let i = segs; i > 0; i--) ring.push(segs * n + i);
  for (let j = segs; j > 0; j--) ring.push(j * n);
  const drop = step * 1.5 + 6;
  ring.forEach((src, r) => {
    const k = n * n + r;
    pos[k * 3] = pos[src * 3]; pos[k * 3 + 1] = pos[src * 3 + 1] - drop; pos[k * 3 + 2] = pos[src * 3 + 2];
    for (let q = 0; q < 3; q++) { nor[k * 3 + q] = nor[src * 3 + q]; col[k * 3 + q] = col[src * 3 + q]; }
    uv[k * 2] = uv[src * 2]; uv[k * 2 + 1] = uv[src * 2 + 1];
    surf[k] = surf[src];
  });
  for (let r = 0; r < ring.length; r++) {
    const a = ring[r], b2 = ring[(r + 1) % ring.length];
    const a2 = n * n + r, b3 = n * n + ((r + 1) % ring.length);
    idx.push(a, b2, a2, b2, b3, a2, a, a2, b2, b2, a2, b3); // both sides
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aSurf', new THREE.BufferAttribute(surf, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return { geo, info, n, step };
}

// The ground of a built tile changed inside a box (a plot was levelled): work out just the points
// in the box again and move them, a few rows a frame, instead of throwing the whole 256 m tile away
// and building it (and its trees and grass) again. The old ground stays drawn until it's done.
const RINGS = new Map(); // segs -> Map(point -> its skirt points), see tileGeometrySteps
function skirtsOf(segs) {
  if (RINGS.has(segs)) return RINGS.get(segs);
  const n = segs + 1, ring = [];
  for (let i = 0; i < segs; i++) ring.push(i);
  for (let j = 0; j < segs; j++) ring.push(j * n + segs);
  for (let i = segs; i > 0; i--) ring.push(segs * n + i);
  for (let j = segs; j > 0; j--) ring.push(j * n);
  const m = new Map();
  ring.forEach((src, r) => { if (!m.has(src)) m.set(src, []); m.get(src).push(n * n + r); });
  RINGS.set(segs, m);
  return m;
}
function* tilePatchSteps(geo, cx, cz, segs, box) {
  const step = CHUNK / segs, n = segs + 1;
  const ox = cx * CHUNK, oz = cz * CHUNK;
  const i0 = Math.max(0, Math.floor((box.x0 - ox) / step)), i1 = Math.min(segs, Math.ceil((box.x1 - ox) / step));
  const j0 = Math.max(0, Math.floor((box.z0 - oz) / step)), j1 = Math.min(segs, Math.ceil((box.z1 - oz) / step));
  if (i0 > i1 || j0 > j1) return;
  // the heights, with a border of one point all round for the slopes (normals)
  const w = i1 - i0 + 3, hs = new Float32Array(w * (j1 - j0 + 3)), info = new Array(hs.length);
  for (let j = j0 - 1; j <= j1 + 1; j++) {
    for (let i = i0 - 1; i <= i1 + 1; i++) {
      const wx = ox + i * step, wz = oz + j * step;
      const s = sample(wx, wz, {});
      rememberHeight(wx, wz, s.h);
      const city = cityFloorAt(wx, wz, 0.3);
      const q = (j - j0 + 1) * w + (i - i0 + 1);
      hs[q] = city ? city.flat - 2.5 : s.h; info[q] = s;
    }
    if ((j - j0) % 6 === 5) yield;
  }
  const pos = geo.attributes.position, nor = geo.attributes.normal, col = geo.attributes.color, surf = geo.attributes.aSurf;
  const skirts = skirtsOf(segs), drop = step * 1.5 + 6, far = segs <= 16;
  const nv = new THREE.Vector3();
  for (let j = j0; j <= j1; j++) {
    for (let i = i0; i <= i1; i++) {
      const q = (j - j0 + 1) * w + (i - i0 + 1), k = j * n + i;
      nv.set(hs[q - 1] - hs[q + 1], 2 * step, hs[q - w] - hs[q + w]).normalize();
      pos.setY(k, hs[q]);
      nor.setXYZ(k, nv.x, nv.y, nv.z);
      groundColor(info[q], nv.y, ox + i * step, oz + j * step, far, tmpC);
      col.setXYZ(k, tmpC.r, tmpC.g, tmpC.b);
      const sf = surfOf(info[q]);
      surf.setX(k, sf);
      for (const e of skirts.get(k) || []) { pos.setY(e, hs[q] - drop); nor.setXYZ(e, nv.x, nv.y, nv.z); col.setXYZ(e, tmpC.r, tmpC.g, tmpC.b); surf.setX(e, sf); }
    }
  }
  pos.needsUpdate = nor.needsUpdate = col.needsUpdate = surf.needsUpdate = true;
  geo.computeBoundingSphere();
}

// ---------- the horizon ----------

// Built a few rows at a time (a generator: each step is a row), so moving the horizon along as you
// travel never stalls a frame: it used to work out all 58,000 of its points in one go every 4 km
let FAR_INDEX = null; // (the triangles are the same every time)
function* farGeometrySteps(centreX, centreZ) {
  const n = FAR_SEGS + 1;
  const step = FAR_SIZE / FAR_SEGS;
  const hs = new Float32Array(n * n);
  const infos = new Array(n * n);
  const x0 = centreX - FAR_SIZE / 2, z0 = centreZ - FAR_SIZE / 2;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) { const s = sample(x0 + i * step, z0 + j * step, {}); hs[j * n + i] = s.h; infos[j * n + i] = s; }
    yield;
  }
  const pos = new Float32Array(n * n * 3);
  const nor = new Float32Array(n * n * 3);
  const col = new Float32Array(n * n * 3);
  const nv = new THREE.Vector3();
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      const H = (di, dj) => hs[Math.min(n - 1, Math.max(0, j + dj)) * n + Math.min(n - 1, Math.max(0, i + di))];
      nv.set(H(-1, 0) - H(1, 0), 2 * step, H(0, -1) - H(0, 1)).normalize();
      // sit a little lower than the detailed tiles, so it never pokes through them
      pos[k * 3] = x0 + i * step - centreX; pos[k * 3 + 1] = hs[k] - 18; pos[k * 3 + 2] = z0 + j * step - centreZ;
      nor[k * 3] = nv.x; nor[k * 3 + 1] = nv.y; nor[k * 3 + 2] = nv.z;
      groundColor(infos[k], nv.y, x0 + i * step, z0 + j * step, true, tmpC);
      col[k * 3] = tmpC.r; col[k * 3 + 1] = tmpC.g; col[k * 3 + 2] = tmpC.b;
    }
    if (j % 8 === 7) yield;
  }
  if (!FAR_INDEX) {
    FAR_INDEX = new Uint32Array(FAR_SEGS * FAR_SEGS * 6);
    let q = 0;
    for (let j = 0; j < FAR_SEGS; j++) for (let i = 0; i < FAR_SEGS; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      FAR_INDEX.set([a, c, b, b, c, d], q); q += 6;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(new THREE.BufferAttribute(FAR_INDEX, 1));
  geo.computeBoundingSphere();
  return geo;
}

// ---------- collisions with trees and rocks ----------

// Does a solid thing stop a body whose feet are at `y`? Only between its foot and its drawn top:
// something built on an upper storey (`y` given) stops you only on that storey, a thing standing
// on the ground stops you only below its top (`groundOf` gives the ground under it), and a low thing
// you can climb onto (a log, a step) doesn't stop you once you are up to it.
export function solidAt(t, y, groundOf = null) {
  const top = t.y !== undefined ? t.y + (t.height || 8) : groundOf ? groundOf(t.x, t.z) + (t.height || 8) : Infinity;
  if (y >= top - 0.4) return false;
  if (t.y !== undefined && y + 1.7 < t.y - (t.sink || 0)) return false;
  if (t.step && t.y + t.height <= y + 0.8) return false;
  return true;
}

export function makeColliderGrid() {
  const cell = 8;
  const grid = new Map();
  const key = (cx, cz) => cx * 100003 + cz;
  return {
    add(list) {
      for (const t of list) {
        const k = key(Math.floor(t.x / cell), Math.floor(t.z / cell));
        if (!grid.has(k)) grid.set(k, []);
        grid.get(k).push(t);
      }
    },
    remove(list) {
      for (const t of list) {
        const arr = grid.get(key(Math.floor(t.x / cell), Math.floor(t.z / cell)));
        if (!arr) continue;
        const i = arr.indexOf(t);
        if (i >= 0) arr.splice(i, 1);
      }
    },
    // everything whose centre is within `r` of (x, z)
    near(x, z, r) {
      const out = [];
      const c0x = Math.floor((x - r) / cell), c1x = Math.floor((x + r) / cell);
      const c0z = Math.floor((z - r) / cell), c1z = Math.floor((z + r) / cell);
      for (let cx = c0x; cx <= c1x; cx++) {
        for (let cz = c0z; cz <= c1z; cz++) {
          const arr = grid.get(key(cx, cz));
          if (!arr) continue;
          // (plain arithmetic: Math.hypot and an empty list for every empty square made rubbish for
          // the browser to clear, megabytes a second in a city, and this is asked hundreds of times a frame)
          for (let i = 0; i < arr.length; i++) { const t = arr[i], dx = t.x - x, dz = t.z - z, far = r + t.r; if (dx * dx + dz * dz <= far * far) out.push(t); }
        }
      }
      return out;
    },
    // `groundOf(x, z)`: the ground as drawn, under things that stand on it without a height of their
    // own (`y`). With it, everything stops you only up to its drawn top (a low wall, a planter, a
    // fence: you go over it once you are above it); without it (bodies with no height) they always do
    push(pos, radius, groundOf = null) {
      const cx = Math.floor(pos.x / cell), cz = Math.floor(pos.z / cell);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const arr = grid.get(key(cx + dx, cz + dz));
          if (!arr) continue;
          for (let i = 0; i < arr.length; i++) {
            const t = arr[i];
            if (t.camOnly || !(t.r > 0)) continue; // (an awning or roof you walk under: it only stops the camera)
            const ox = pos.x - t.x, oz = pos.z - t.z;
            const min = t.r + radius;
            if (ox * ox + oz * oz >= min * min) continue; // (not touching: the usual case)
            const d = Math.sqrt(ox * ox + oz * oz);
            if (d <= 1e-4) continue;
            if (pos.y !== undefined && !solidAt(t, pos.y, groundOf)) continue;
            pos.x = t.x + (ox / d) * min;
            pos.z = t.z + (oz / d) * min;
          }
        }
      }
    },
  };
}

// ---------- the streaming world ----------

export function createLand(scene) {
  const detail = detailTextures();
  const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: detail.map, roughness: 0.95, metalness: 0 });
  const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  // The horizon is coarse (a point every 200 m), so in a narrow valley it can rise above the real
  // ground. Wherever the detailed land is already drawn, the horizon is not drawn at all.
  const nearBox = { value: new THREE.Vector4(1, 1, -1, -1) }; // minX, minZ, maxX, maxZ (empty to start)
  farMat.onBeforeCompile = (sh) => {
    sh.uniforms.uNearBox = nearBox;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFarW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFarW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFarW;\nuniform vec4 uNearBox;')
      .replace('void main() {', 'void main() {\n  if (vFarW.x > uNearBox.x && vFarW.y > uNearBox.y && vFarW.x < uNearBox.z && vFarW.y < uNearBox.w) discard;');
  };
  // Beaches: the sand just over the sea is dark and wet, and the waves wash up it and slide back,
  // leaving a line of foam that follows the shore (the height over the sea is the same all along a
  // beach, so the line takes the shore's shape). Snow and ice are left alone (they are pale).
  const surfTime = { value: 0 };
  groundMat.onBeforeCompile = (sh) => {
    sh.uniforms.uSurfT = surfTime;
    sh.uniforms.uWet = WIND.uWet; sh.uniforms.uSnow = WIND.uSnow; sh.uniforms.uFrost = WIND.uFrost;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSurf;\nvarying vec3 vGroundW;\nvarying float vSurf;\nvarying float vFlat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGroundW = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvSurf = aSurf;\nvFlat = objectNormal.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vGroundW;
varying float vSurf;
varying float vFlat;
uniform float uSurfT;
uniform float uWet;
uniform float uSnow;
uniform float uFrost;
float puddle = 0.0;
float surfHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float surfNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(surfHash(i), surfHash(i + vec2(1, 0)), f.x), mix(surfHash(i + vec2(0, 1)), surfHash(i + vec2(1, 1)), f.x), f.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float surfWet = 0.0;
if (vGroundW.y > -0.8 && vGroundW.y < 1.2 && dot(diffuseColor.rgb, vec3(0.333)) < 0.72) {
  vec2 sp = vGroundW.xz;
  float along = surfNoise(sp * 0.012) * 6.2831;            // (each stretch of beach has its own timing)
  float cyc = fract(uSurfT * (0.11 + 0.05 * (1.0 - vSurf)) + along / 6.2831); // a wave every 9 s (rivers lap quicker)
  float up = smoothstep(0.0, 0.3, cyc) * (1.0 - smoothstep(0.3, 1.0, cyc)); // quick run up, slow slide back
  // how far up it runs: a beach a good way, a river or lake bank only a hand's width
  float reach = mix(-0.05 - 0.2 * vSurf, 0.08 + 0.42 * vSurf + surfNoise(sp * 0.05) * (0.04 + 0.22 * vSurf), up);
  surfWet = 1.0 - smoothstep(0.0, 0.3 + 0.55 * vSurf, vGroundW.y);
  diffuseColor.rgb *= 1.0 - 0.36 * surfWet;
  // the thin sheet of water still running up (darker, and it shines), and the lace of foam at its edge
  float sheet = smoothstep(reach + 0.02, reach - 0.04, vGroundW.y) * step(0.0, vGroundW.y);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.74, 0.8), sheet * 0.8);
  surfWet = max(surfWet, sheet);
  float lace = surfNoise(sp * 1.7 + vec2(uSurfT * 0.25, 0.0)) * 0.55 + surfNoise(sp * 5.3 - vec2(0.0, uSurfT * 0.3)) * 0.45;
  float edge = smoothstep(0.05 + 0.06 * vSurf, 0.0, abs(vGroundW.y - reach)) * smoothstep(0.3, 0.62, lace) * (0.35 + 0.65 * up);
  float rest = smoothstep(0.05, 0.0, abs(vGroundW.y - 0.02)) * smoothstep(0.4, 0.65, lace) * vSurf; // (on a beach, always a little foam at the waterline)
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.93, 0.94), clamp(max(edge, rest * 0.6) * 0.9, 0.0, 1.0));
}
// the weather left on the ground: rain darkens it and pools in the flat hollows; snow lies on the
// gentler slopes (thin first, in patches, then all over); frost whitens it a little
if (uWet + uSnow + uFrost > 0.001) {
  // (each part works out its noise only when its weather is about: rain alone costs little)
  vec2 wp = vGroundW.xz;
  float pale = dot(diffuseColor.rgb, vec3(0.333));
  float patchy = uSnow + uFrost > 0.001 ? surfNoise(wp * 0.11) * 0.65 + surfNoise(wp * 0.6) * 0.35 : 0.5;
  float lie = uSnow * smoothstep(0.62, 0.86, vFlat) * smoothstep(0.0, 0.35, uSnow * 1.3 - (1.0 - patchy) * 0.6);
  if (uWet > 0.001 && pale < 0.72) {
    diffuseColor.rgb *= 1.0 - 0.22 * uWet * (1.0 - lie);
    if (vFlat > 0.982) puddle = uWet * smoothstep(0.982, 0.995, vFlat) * smoothstep(0.66, 0.72, surfNoise(wp * 0.13 + 3.1) * 0.8 + surfNoise(wp * 0.7) * 0.2) * (1.0 - lie);
    diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.35, 0.38, 0.42), puddle);
    surfWet = max(surfWet, uWet * 0.7);
  }
  if (lie > 0.001) {
    // (snow keeps a little of the ground's grain, so it is not a flat white sheet, and drifts deeper in places)
    float grain = dot(sampledDiffuseColor.rgb, vec3(0.333));
    vec3 snow = vec3(0.89, 0.92, 0.96) * (0.84 + 0.22 * grain) * (0.93 + 0.1 * patchy);
    diffuseColor.rgb = mix(diffuseColor.rgb, snow, clamp(lie, 0.0, 1.0));
  }
  if (uFrost > 0.001 && vFlat > 0.5) {
    float rime = smoothstep(0.4, 0.78, surfNoise(wp * 2.3) * 0.6 + surfNoise(wp * 7.1) * 0.4) * (0.5 + 0.5 * patchy); // (a fine white fur, thicker in places)
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.84, 0.88, 0.92), uFrost * 0.45 * smoothstep(0.5, 0.9, vFlat) * rime);
  }
}`)
      // rain rings spreading on the puddles
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
if (puddle > 0.05) {
  vec2 rp = vGroundW.xz * 4.0, cell = floor(rp); // (rings a hand across)
  vec2 rg = vec2(0.0);
  for (int k = 0; k < 4; k++) {
    vec2 c = cell + vec2(float(k / 2), float(k - (k / 2) * 2));
    float h = surfHash(c), age = fract(uSurfT * 0.9 + h * 7.0);
    vec2 d = rp - (c + vec2(surfHash(c + 1.7), surfHash(c + 4.3)));
    float r = length(d), w = age * 0.7;
    rg += d / max(r, 1e-3) * sin(clamp((r - w) * 30.0, -3.1416, 3.1416)) * (1.0 - age) * (1.0 - age) * step(abs(r - w), 0.105);
  }
  vec3 wx = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz), wz = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  normal = normalize(normal + (wx * rg.x + wz * rg.y) * 0.12 * puddle * uWet);
}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.28, surfWet * 0.85);\nroughnessFactor = mix(roughnessFactor, 0.05, puddle);');
  };
  groundMat.customProgramCacheKey = () => 'ground-surf';
  const colliders = makeColliderGrid();
  const veg = scenery();

  const tiles = new Map(); // key -> { mesh, segs, veg, cx, cz }
  const broken = new Set(); // small trees and bushes already broken this session
  const root = new THREE.Group();
  root.matrixAutoUpdate = false; // (it never moves; nor do the tiles and trees in it: see freezeStill)
  scene.add(root);

  // the sea, lakes and rivers all sit at sea level
  const normals = waterNormals();
  normals.repeat.set((FAR_SIZE * 1.4) / 14, (FAR_SIZE * 1.4) / 14);
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#1f4f62', roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.86, side: THREE.DoubleSide,
    normalMap: normals, normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const water = new THREE.Mesh(seaGeometry(FAR_SIZE * 1.4), waterMat);
  water.position.y = SEA_LEVEL;
  water.receiveShadow = true;
  scene.add(water);
  const rivers = createRivers(scene, waterMat); // (the rivers' flowing water, laid near you)
  const falls = createWaterfalls(scene); // (and the waterfalls near you)

  // inland lakes, each with its own water surface
  const lakeMats = [], lakeDiscs = [];
  for (const L of lakesWithLevels()) {
    if (isFrozen(L)) continue; // (ice: the land itself is drawn flat and pale blue there)
    const n = normals.clone();
    n.repeat.set((L.r * 2.6) / 14, (L.r * 2.6) / 14);
    const lakeMat = waterMat.clone();
    lakeMat.normalMap = n;
    lakeMats.push(lakeMat);
    const disc = new THREE.Mesh(flatDisc(L.r * LAKE_DRAWN, 64, Math.max(8, (L.r * LAKE_DRAWN) / 12)), lakeMat);
    disc.position.set(L.x, L.level, L.z);
    disc.receiveShadow = true;
    disc.userData.reach = L.r * LAKE_DRAWN + 30000; // far lakes are hidden (the fog covers them anyway)
    lakeDiscs.push(disc);
    scene.add(disc);
  }

  // the sea's swell: long waves rolling in from the open sea on top of the small ripples (only the
  // sea; lakes and rivers are calm), fading out far off where they would only shimmer
  waterMat.onBeforeCompile = (sh) => {
    sh.uniforms.uSurfT = surfTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vSeaW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeaW = (modelMatrix * vec4(transformed, 1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSeaW;\nuniform float uSurfT;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec2 g = vec2(0.0);
  // (direction, length in metres, steepness): phase speed sqrt(g k) like real deep-water waves
  const vec3 W0 = vec3(0.81, 0.59, 46.0), W1 = vec3(0.45, 0.89, 27.0), W2 = vec3(0.97, -0.24, 15.0), W3 = vec3(0.2, 0.98, 8.5);
  vec3 Ws[4]; Ws[0] = W0; Ws[1] = W1; Ws[2] = W2; Ws[3] = W3;
  float steep[4]; steep[0] = 0.10; steep[1] = 0.08; steep[2] = 0.06; steep[3] = 0.045;
  for (int i = 0; i < 4; i++) {
    float k = 6.2831 / Ws[i].z;
    float ph = dot(Ws[i].xy, vSeaW) * k - uSurfT * sqrt(9.81 * k);
    g += Ws[i].xy * cos(ph) * steep[i];
  }
  float fade = 1.0 - smoothstep(150.0, 900.0, length(vSeaW - cameraPosition.xz));
  vec3 sx = normalize((viewMatrix * vec4(1.0, 0.0, 0.0, 0.0)).xyz), sz = normalize((viewMatrix * vec4(0.0, 0.0, 1.0, 0.0)).xyz);
  normal = normalize(normal - (sx * g.x + sz * g.y) * fade);
}`);
  };
  waterMat.customProgramCacheKey = () => 'sea-swell';

  let far = null;
  let farCentre = null;
  let farJob = null; // the next horizon, being built a few rows a frame (the old one stays till it's done)
  function placeFar(x, z, budgetMs) {
    const cx = Math.round(x / 1000) * 1000, cz = Math.round(z / 1000) * 1000;
    if (farJob?.cx !== cx || farJob?.cz !== cz) farJob = { it: farGeometrySteps(cx, cz), cx, cz };
    const t0 = performance.now();
    let r;
    do r = farJob.it.next(); while (!r.done && performance.now() - t0 < budgetMs);
    if (!r.done) return;
    const geo = r.value;
    if (far) { far.geometry.dispose(); far.geometry = geo; } else {
      far = new THREE.Mesh(geo, farMat);
      far.receiveShadow = false;
      scene.add(far);
    }
    far.position.set(cx, 0, cz);
    farCentre = { x: cx, z: cz };
    farJob = null;
  }

  const tkey = (cx, cz) => `${cx},${cz}`;
  const lodFor = (d) => { for (const [r, s] of LODS) if (d <= r) return s; return 0; };

  // A tile being built a few rows a frame: key -> { segs, it }. Building a whole detailed tile
  // (4,500 points of the land) in one frame was the biggest stutter while walking.
  const building = new Map();
  // work on tile (cx, cz) for up to budgetMs; the finished tile, or null if it isn't done yet
  function buildTile(cx, cz, segs, d, budgetMs = Infinity) {
    const k0 = tkey(cx, cz);
    let b = building.get(k0);
    if (!b || b.segs !== segs) building.set(k0, (b = { segs, it: tileGeometrySteps(cx, cz, segs) }));
    const t0 = performance.now();
    let r;
    do r = b.it.next(); while (!r.done && performance.now() - t0 < budgetMs);
    if (!r.done) return null;
    building.delete(k0);
    const { geo } = r.value;
    const mesh = new THREE.Mesh(geo, groundMat);
    mesh.position.set(cx * CHUNK, 0, cz * CHUNK);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    const k = tkey(cx, cz);
    const old = tiles.get(k);
    if (old) { root.remove(old.mesh); old.mesh.geometry.dispose(); }
    root.add(mesh);
    const t = { mesh, segs, cx, cz, veg: old?.veg || null, grass: old?.grass || null, noGrass: !!old?.noGrass, vegIt: old?.vegIt || null, grassIt: old?.grassIt || null };
    tiles.set(k, t);
    return t;
  }

  // Trees and grass for a tile, a few rows at a time: with `budgetMs` (while walking) each step stops
  // when its time is up and carries on next frame; the trees first, then the grass, never both in one
  // frame. Making a tile's grass in one go was a ~30 ms stall each time you came to a new tile (it
  // showed most going up mountains, where new tiles come into reach quickly).
  function setVeg(t, want, wantGrass, budgetMs = Infinity) {
    const t0 = performance.now();
    const run = (it) => { let r; do r = it.next(); while (!r.done && performance.now() - t0 < budgetMs); return r.done ? r.value : undefined; };
    if (want && !t.veg) {
      t.vegIt ||= veg.forTileSteps(t.cx, t.cz, CHUNK, (k) => broken.has(k));
      const v = run(t.vegIt);
      if (v === undefined) return;
      t.vegIt = null;
      t.veg = v;
      t.veg.view(lastX, lastZ);
      freezeStill(t.veg.group);
      root.add(t.veg.group);
      colliders.add(t.veg.solid);
      if (budgetMs !== Infinity && wantGrass && !t.grass && !t.noGrass) return;
    } else if (!want) {
      t.vegIt = null;
      if (t.veg) {
        root.remove(t.veg.group);
        colliders.remove(t.veg.solid);
        t.veg.dispose();
        t.veg = null;
      }
    }
    if (wantGrass && !t.grass && !t.noGrass) {
      t.grassIt ||= veg.grassSteps(t.cx, t.cz, CHUNK);
      const g = run(t.grassIt);
      if (g === undefined) return;
      t.grassIt = null;
      // (no grass grows here: remembered, so it isn't looked for again every frame, which it was,
      // all over the mountains, the snow and the deserts)
      t.grass = g; t.noGrass = !g;
      if (g) { freezeStill(g); root.add(g); }
    } else if (!wantGrass) {
      t.grassIt = null;
      if (t.grass) { root.remove(t.grass); t.grass.dispose(); }
      t.grass = null; t.noGrass = false;
    }
  }

  // Bring the land around (x, z) up to date. `budgetMs` limits the work per frame;
  // pass Infinity to build everything at once (used while the loading clouds are up).
  let lastX = 0, lastZ = 0;
  function update(x, z, budgetMs = 6) {
    lastX = x; lastZ = z;
    for (const t of tiles.values()) t.veg?.view(x, z);
    for (const d of lakeDiscs) d.visible = Math.hypot(x - d.position.x, z - d.position.z) < d.userData.reach;
    if (!farCentre) placeFar(x, z, Infinity);
    else if (farJob || Math.hypot(x - farCentre.x, z - farCentre.z) > FAR_RECENTRE) placeFar(farJob && budgetMs !== Infinity ? farJob.cx : x, farJob && budgetMs !== Infinity ? farJob.cz : z, Math.min(budgetMs, 3));
    // snap the water to whole ripple repeats so the ripples don't jump when it moves
    water.position.set(Math.round(x / 1400) * 1400, SEA_LEVEL, Math.round(z / 1400) * 1400);
    rivers.update(x, z);
    falls.update(x, z);

    const pcx = Math.floor(x / CHUNK), pcz = Math.floor(z / CHUNK);
    const maxR = LODS[LODS.length - 1][0];
    const jobs = [];
    const keep = new Set();
    for (let dz = -maxR; dz <= maxR; dz++) {
      for (let dx = -maxR; dx <= maxR; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dz));
        const segs = lodFor(d);
        const cx = pcx + dx, cz = pcz + dz;
        const k = tkey(cx, cz);
        keep.add(k);
        const t = tiles.get(k);
        if (!t || t.segs !== segs) jobs.push({ cx, cz, segs, d, kind: 'tile' });
        const wantVeg = d <= VEG_RANGE, wantGrass = d <= GRASS_RANGE;
        if (t && (!!t.veg !== wantVeg || !!(t.grass || t.noGrass) !== wantGrass)) jobs.push({ cx, cz, d, kind: 'veg', wantVeg, wantGrass });
      }
    }
    for (const k of building.keys()) if (!keep.has(k)) building.delete(k);
    for (const [k, t] of tiles) {
      if (keep.has(k)) continue;
      setVeg(t, false, false);
      root.remove(t.mesh);
      t.mesh.geometry.dispose();
      tiles.delete(k);
    }
    jobs.sort((a, b) => a.d - b.d);
    const start = performance.now();
    const mending = runPatches(budgetMs);
    for (const j of jobs) {
      if (performance.now() - start > budgetMs) break;
      if (j.kind === 'tile') {
        const t = buildTile(j.cx, j.cz, j.segs, j.d, budgetMs === Infinity ? Infinity : Math.max(2, budgetMs - (performance.now() - start)));
        if (!t) break; // (carries on next frame)
        // its trees and grass come on a later frame (a 'veg' job), so one frame never pays for both
        // (when everything is built at once, behind the loading clouds, they come now)
        if (budgetMs === Infinity) setVeg(t, j.d <= VEG_RANGE, j.d <= GRASS_RANGE);
      } else {
        const t = tiles.get(tkey(j.cx, j.cz));
        if (t) setVeg(t, j.wantVeg, j.wantGrass, budgetMs === Infinity ? Infinity : Math.max(1, budgetMs - (performance.now() - start)));
      }
    }
    // the square around you where every detailed tile is built: the horizon is hidden inside it
    let r = maxR;
    for (const j of jobs) if (j.kind === 'tile' && j.d <= r && !tiles.has(tkey(j.cx, j.cz))) r = j.d - 1;
    if (r >= 0) nearBox.value.set((pcx - r) * CHUNK, (pcz - r) * CHUNK, (pcx + r + 1) * CHUNK, (pcz + r + 1) * CHUNK);
    else nearBox.value.set(1, 1, -1, -1);
    return jobs.length + mending;
  }

  // A tree that has come down (felling.js): it stops blocking and won't grow back when the land is
  // rebuilt, but it is still drawn (lying where it fell) until it is broken up
  function fellThing(entry) {
    colliders.remove([entry, ...(entry.roots || [])]);
    broken.add(entry.key);
  }
  // Break a bush or small tree: hide it, stop it blocking, and remember it
  function breakThing(entry) {
    hideInstance(entry.mesh, entry.index);
    fellThing(entry);
    return BREAKABLE[entry.kind];
  }

  // The ground changed inside a box (a plot was cleared or levelled): the tiles there are mended in
  // place over the next frames (see tilePatchSteps), and their trees, rocks and grass with them
  const patches = []; // [{ t, it, box }]
  function refreshAt(box) {
    for (const [k, t] of tiles) {
      const x0 = t.cx * CHUNK, z0 = t.cz * CHUNK;
      if (box.x1 < x0 || box.x0 > x0 + CHUNK || box.z1 < z0 || box.z0 > z0 + CHUNK) continue;
      patches.push({ t, k, box, it: tilePatchSteps(t.mesh.geometry, t.cx, t.cz, t.segs, box) });
      building.delete(k); // (a tile half-built from the old ground starts again)
    }
  }
  // work through the mending for up to budgetMs
  function runPatches(budgetMs) {
    const t0 = performance.now();
    while (patches.length && performance.now() - t0 < budgetMs) {
      const P = patches[0];
      if (tiles.get(P.k) !== P.t) { patches.shift(); continue; } // (rebuilt meanwhile, from the new ground)
      if (!P.it.next().done) continue;
      patches.shift();
      const t = P.t;
      if (t.veg) { colliders.remove(t.veg.refresh(P.box)); t.veg.view(lastX, lastZ); }
      if (t.grass) veg.refreshGrass(t.grass, P.box);
    }
    return patches.length;
  }

  // graphics quality: how far the land, trees and grass reach (tiles catch up on the next updates)
  function setQuality(q) {
    LODS = q.lods; VEG_RANGE = q.veg; GRASS_RANGE = q.grass;
    setSceneryQuality(q);
    for (const t of tiles.values()) { if (t.grass) { root.remove(t.grass); t.grass.dispose(); } t.grass = null; t.noGrass = false; t.grassIt = null; } // regrown at the new thickness
  }

  return {
    update,
    refreshAt,
    setQuality,
    colliders,
    breakThing,
    fellThing,
    animate(t, light = 1) {
      // the ripples drift and swell, so the water looks like it moves (each repeat is 14 m)
      normals.offset.set(t * 0.03, t * 0.019);
      waterMat.normalScale.setScalar(0.3 + Math.sin(t * 0.7) * 0.08);
      for (const L of lakeMats) { L.normalMap.offset.set(t * 0.024, -t * 0.016); L.normalScale.copy(waterMat.normalScale); }
      surfTime.value = t;
      rivers.animate(t, light);
      falls.animate(t, light);
      veg.animate?.(t);
    },
    dispose() {
      for (const t of tiles.values()) { setVeg(t, false, false); t.mesh.geometry.dispose(); }
      tiles.clear();
      far?.geometry.dispose();
      rivers.dispose();
      falls.dispose();
    },
  };
}
