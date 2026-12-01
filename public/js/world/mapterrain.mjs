// The world map's painted relief: the real ground of the game (data/world-layout.mjs), measured once
// at one point every 400 m, then painted like an atlas: hill-shaded mountains, snow, forests seen from
// above, beaches, marsh, lakes, and a sea that deepens away from the coast with ripple lines round it.
// No DOM here: it runs in a worker (mapworker.js), or on the page in small slices when a worker can't.
import { sample, REGIONS, WILD_LANDS, METRES_PER_PX, ORIGIN_PX, SEA_LEVEL } from '../data/world-layout.mjs';

export const RW = 1600, RH = 1000; // one cell for every map pixel (400 m)

const OWNERS = [null, ...REGIONS.map((r) => r.id), ...WILD_LANDS.map((w) => w.id)];
const OWNER_OF = new Map(OWNERS.map((id, i) => [id, i]));
const LOOKS = [null, 'heart', 'peaks', 'warrens', 'fae', 'mire', 'frost', 'sun'];
const BIOMES = [null, 'plains', 'volcanic', 'icefield', 'steppe', 'fae', 'badlands', 'highland', 'hills', 'jungle', 'darkwood', 'forest', 'lakeland', 'oasis', 'desert', 'swamp'];
const code = (list, v) => Math.max(0, list.indexOf(v));

// The measured ground. `rows(F, r0, r1)` fills rows r0..r1-1 (so a page can do it a little at a time).
export function newFields() {
  const n = RW * RH;
  return { h: new Float32Array(n), flags: new Uint8Array(n), forest: new Uint8Array(n), look: new Uint8Array(n), biome: new Uint8Array(n), owner: new Uint8Array(n), wet: new Uint8Array(n), dark: new Uint8Array(n), done: 0 };
}
const s = {};
export function fillRows(F, r0, r1) {
  for (let j = r0; j < r1; j++) {
    const z = (j + 0.5 - ORIGIN_PX.y) * METRES_PER_PX;
    for (let i = 0; i < RW; i++) {
      sample((i + 0.5 - ORIGIN_PX.x) * METRES_PER_PX, z, s);
      const k = j * RW + i;
      const water = s.h < s.water && !s.ice;
      F.h[k] = water ? s.water : s.h;
      // bit 1: water; bit 2: a lake (water above the sea); bit 4: ice
      F.flags[k] = (water ? 1 : 0) | (water && s.water > SEA_LEVEL + 0.05 ? 2 : 0) | (s.ice ? 4 : 0);
      F.forest[k] = Math.round(s.forest * 255);
      F.look[k] = code(LOOKS, s.look);
      F.biome[k] = code(BIOMES, s.biome);
      F.owner[k] = s.isle ? OWNER_OF.get(s.isle) ?? 0 : OWNER_OF.get(s.region) ?? 0;
      F.wet[k] = Math.round(Math.min(1, s.wet || 0) * 255);
      F.dark[k] = Math.round(Math.min(1, s.dark || 0) * 255);
    }
  }
  F.done = Math.max(F.done, r1);
}

// --- small noise (value noise on a hashed grid), the same everywhere it runs ---
function hash(x, y) { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm2 = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1 + 7, y * 2.1 - 3) * 0.3 + vnoise(x * 4.3 - 11, y * 4.3 + 5) * 0.15;

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PAL = {
  // open ground, by the kind of land (the Heartland by its parts): rich, sunlit colours
  plains: hex('#d2c35a'), forest: hex('#7fb04a'), hills: hex('#8fba52'), highland: hex('#a99c74'), lakeland: hex('#74b65a'),
  jungle: hex('#4fae3e'), darkwood: hex('#4c6a3a'), heart: hex('#86b850'),
  peaks: hex('#9a7a5e'), volcanic: hex('#6a4f45'), warrens: hex('#c79a68'), badlands: hex('#c7875a'), steppe: hex('#c2a462'),
  fae: hex('#6cc79a'), mire: hex('#7c9a48'), swamp: hex('#5f8a4c'), frost: hex('#eef4f8'), icefield: hex('#f4f8fb'),
  sun: hex('#f0cf86'), desert: hex('#f2d18a'), oasis: hex('#8cc85a'),
  // tree crowns (light and dark), by land
  crownHeart: [hex('#4f9a36'), hex('#1f5a24')], crownDark: [hex('#2f5a36'), hex('#0f2a1c')], crownJungle: [hex('#3fae3c'), hex('#135e2a')],
  crownFae: [hex('#48c49a'), hex('#167a62')], crownMire: [hex('#5c8a38'), hex('#25481f')], crownFrost: [hex('#3f7a62'), hex('#173e34')],
  rock: hex('#9a8f80'), dune: hex('#e0a95e'), rim: hex('#fff4d6'), meadow: hex('#b4d062'), olive: hex('#6a9440'), scree: hex('#b6a993'), snow: hex('#ffffff'), sand: hex('#f6e2a8'), ink: hex('#3a2a18'),
  shallow: hex('#5fd6cc'), mid: hex('#2c9cc0'), deep: hex('#1f6a9e'), abyss: hex('#174a7c'), foam: hex('#f2fbff'),
  lake: hex('#3aa6c8'), lakeDeep: hex('#1f6ea6'), ice: hex('#d8eef8'), marshWater: hex('#3f8a86'),
  sunlit: hex('#ffe2a0'), shadow: hex('#2a3f78'),
};
const mixInto = (o, a, b, t) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; };
const mixOn = (o, b, t) => { o[0] += (b[0] - o[0]) * t; o[1] += (b[1] - o[1]) * t; o[2] += (b[2] - o[2]) * t; };
const sstep = (v, a, b) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

// distance (in cells) from every cell to the nearest cell where `isSrc` is 1 (two-pass chamfer)
function distance(isSrc) {
  const n = RW * RH, d = new Float32Array(n);
  for (let k = 0; k < n; k++) d[k] = isSrc[k] ? 0 : 1e6;
  const D = 1, E = 1.4142;
  for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
    const k = j * RW + i; let v = d[k];
    if (i > 0) v = Math.min(v, d[k - 1] + D);
    if (j > 0) { v = Math.min(v, d[k - RW] + D); if (i > 0) v = Math.min(v, d[k - RW - 1] + E); if (i < RW - 1) v = Math.min(v, d[k - RW + 1] + E); }
    d[k] = v;
  }
  for (let j = RH - 1; j >= 0; j--) for (let i = RW - 1; i >= 0; i--) {
    const k = j * RW + i; let v = d[k];
    if (i < RW - 1) v = Math.min(v, d[k + 1] + D);
    if (j < RH - 1) { v = Math.min(v, d[k + RW] + D); if (i < RW - 1) v = Math.min(v, d[k + RW + 1] + E); if (i > 0) v = Math.min(v, d[k + RW - 1] + E); }
    d[k] = v;
  }
  return d;
}

// box blur (radius r) of `src` over the cells where `mask` is 1, in place into a new array
function blur(src, mask, r) {
  const n = RW * RH, tmp = new Float32Array(n), out = new Float32Array(n);
  for (let j = 0; j < RH; j++) { // across
    let sum = 0, cnt = 0;
    const row = j * RW;
    for (let i = -r; i < RW + r; i++) {
      const a = i + r, b = i - r - 1;
      if (a < RW && mask[row + a]) { sum += src[row + a]; cnt++; }
      if (b >= 0 && mask[row + b]) { sum -= src[row + b]; cnt--; }
      if (i >= 0) tmp[row + i] = cnt ? sum / cnt : src[row + i];
    }
  }
  for (let i = 0; i < RW; i++) { // and down
    let sum = 0, cnt = 0;
    for (let j = -r; j < RH + r; j++) {
      const a = j + r, b = j - r - 1;
      if (a < RH && mask[a * RW + i]) { sum += tmp[a * RW + i]; cnt++; }
      if (b >= 0 && mask[b * RW + i]) { sum -= tmp[b * RW + i]; cnt--; }
      if (j >= 0) out[j * RW + i] = mask[j * RW + i] && cnt ? sum / cnt : src[j * RW + i];
    }
  }
  return out;
}

// Paint the relief for the lands this map shows (`visible`: their ids, or null for every land).
// A land not on it is open sea. Returns RGBA bytes, RW × RH.
export function paintRelief(F, visible) {
  const steps = reliefSteps(F, visible);
  for (;;) { const r = steps.next(); if (r.done) return r.value; }
}
// The same, a step at a time (each `yield` is a place to stop for a while): for a page with no worker.
export function* reliefSteps(F, visible) {
  const n = RW * RH;
  const show = new Uint8Array(OWNERS.length);
  OWNERS.forEach((id, i) => { show[i] = i && (!visible || visible.includes(id)) ? 1 : 0; });
  const land = new Uint8Array(n);
  for (let k = 0; k < n; k++) land[k] = show[F.owner[k]] && !(F.flags[k] & 1) ? 1 : 0;
  // a river is thinner than a cell: the odd cell of river water inland is painted as land (the river
  // itself is drawn over it as a line, see mapdraw.js)
  // (only water with land on both sides: a lake or a bay, wider than that, stays water)
  const isLand = (q) => land[q] === 1;
  for (let k = RW; k < n - RW; k++) {
    if (land[k] || !show[F.owner[k]] || F.flags[k] & 6) continue;
    if ((isLand(k - 1) && isLand(k + 1)) || (isLand(k - RW) && isLand(k + RW)) || (isLand(k - RW - 1) && isLand(k + RW + 1)) || (isLand(k - RW + 1) && isLand(k + RW - 1))) land[k] = 2;
  }
  for (let k = 0; k < n; k++) if (land[k] === 2) land[k] = 1;
  // the open sea: all water joined to the edge of the map. Water shut in by land is a lake.
  const open = new Uint8Array(n), stack = [];
  for (let i = 0; i < RW; i++) stack.push(i, (RH - 1) * RW + i);
  for (let j = 0; j < RH; j++) stack.push(j * RW, j * RW + RW - 1);
  while (stack.length) {
    const k = stack.pop();
    if (open[k] || land[k]) continue;
    if (show[F.owner[k]] && F.flags[k] & 6) continue; // (a land's own lake is never sea)
    open[k] = 1;
    const i = k % RW;
    if (i > 0) stack.push(k - 1);
    if (i < RW - 1) stack.push(k + 1);
    if (k >= RW) stack.push(k - RW);
    if (k < n - RW) stack.push(k + RW);
  }
  const notLand = new Uint8Array(n);
  for (let k = 0; k < n; k++) notLand[k] = land[k] ? 0 : 1;
  yield;
  const seaD = distance(land);    // how far from land (out to sea, or into a lake)
  yield;
  const landD = distance(notLand); // how far inland
  yield;

  // the shape of the ground, smoothed (at 400 m a cell, the small bumps would only be noise),
  // and the colour of the open ground, blended so one kind of land fades into the next
  const hRaw = new Float32Array(n);
  for (let k = 0; k < n; k++) hRaw[k] = land[k] ? 260 * Math.log1p(Math.max(0, F.h[k]) / 260) : 0; // (big ranges a little flattened, so the hills still show)
  const hs = blur(blur(hRaw, land, 2), land, 1);     // the finer shape
  const hb = blur(blur(hRaw, land, 6), land, 4);     // the great shapes (ranges, valleys)
  yield;
  const hReal = new Float32Array(n);
  for (let k = 0; k < n; k++) hReal[k] = land[k] ? Math.max(0, F.h[k]) : 0;
  const hm = blur(blur(hReal, land, 5), land, 3);   // real heights, smoothed: where snow and bare rock lie
  yield;
  const g = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let k = 0; k < n; k++) {
    if (!land[k]) continue;
    const gr = PAL[BIOMES[F.biome[k]]] || PAL[LOOKS[F.look[k]]] || PAL.heart;
    g[0][k] = gr[0]; g[1][k] = gr[1]; g[2][k] = gr[2];
  }
  for (let ch = 0; ch < 3; ch++) { g[ch] = blur(blur(g[ch], land, 7), land, 5); yield; }

  const out = new Uint8ClampedArray(n * 4);
  const c = [0, 0, 0], t = [0, 0, 0];
  // the light: from the north-west, high; a second, softer one from the north fills the shadows
  const L1 = [-0.6, -0.5, 0.62], L2 = [0, -0.6, 0.8];
  const EX = 8 / METRES_PER_PX; // heights made steeper so the hills read at this size
  const shadeAt = (gx, gy) => {
    const nx = -gx * EX, ny = -gy * EX, len = Math.hypot(nx, ny, 1);
    const a = (nx * L1[0] + ny * L1[1] + L1[2]) / len / L1[2], b = (nx * L2[0] + ny * L2[1] + L2[2]) / len / L2[2];
    return Math.max(0.42, Math.min(1.45, a * 0.72 + b * 0.28));
  };

  for (let j = 0; j < RH; j++) for (let i = 0; i < RW; i++) {
    if (!i && j % 40 === 39) yield;
    const k = j * RW + i;
    const fl = F.flags[k];
    const n1 = fbm2(i / 3.2, j / 3.2), grain = hash(i * 3 + 1, j * 7 + 2);
    let shade = 1;
    if (land[k]) {
      const look = LOOKS[F.look[k]], biome = BIOMES[F.biome[k]];
      const h = hm[k];
      c[0] = g[0][k]; c[1] = g[1][k]; c[2] = g[2][k];
      // the ground is never quite one colour: darker and lighter patches, and fields of other greens
      mixOn(c, PAL.ink, (fbm2(i / 14, j / 14) - 0.5) * 0.14 + 0.03);
      const patch = fbm2(i / 40 + 3, j / 40 - 7);
      if (look === 'heart' || look === 'fae' || look === 'mire') mixOn(c, patch > 0.5 ? PAL.meadow : PAL.olive, Math.abs(patch - 0.5) * 0.5);
      if (look === 'sun' || biome === 'desert') { // dunes: long soft ridges
        const dune = Math.sin(i * 0.34 + j * 0.12 + fbm2(i / 22, j / 22) * 7) * 0.5 + 0.5;
        mixOn(c, PAL.dune, dune * 0.2);
      }
      // marsh: pools of standing water in the reeds
      const wt = F.wet[k] / 255;
      if (wt > 0.05) mixOn(c, PAL.marshWater, wt * 0.45 * sstep(n1, 0.48, 0.66));
      // trees, seen from above: a carpet of crowns, each lit on its north-west side
      const fo = F.forest[k] / 255;
      let crownH = 0;
      if (fo > 0.06) {
        const crown = biome === 'jungle' ? PAL.crownJungle : look === 'fae' ? PAL.crownFae
          : look === 'mire' || biome === 'swamp' ? PAL.crownMire : look === 'frost' ? PAL.crownFrost : PAL.crownHeart;
        const cover = sstep(fo, 0.06, 0.45) * (0.75 + 0.25 * n1);
        const tree = (x, y) => vnoise(x / 1.7, y / 1.7) * 0.75 + hash(x, y) * 0.25;
        const here = tree(i, j);
        crownH = cover * (here - (tree(i - 1, j) + tree(i, j - 1)) * 0.5); // > 0: the sunlit side of a crown
        mixInto(t, crown[1], crown[0], Math.min(1, Math.max(0, here * 0.8 + crownH * 1.4)));
        mixOn(c, t, Math.min(1, cover));
        if (F.dark[k]) mixOn(c, PAL.crownDark[1], F.dark[k] / 255 * 0.55 * cover); // the Dark Forests
      }
      // bare rock on steep and high ground, scree below it, snow on the tops
      const gx = i > 0 && i < RW - 1 ? (hs[k + 1] - hs[k - 1]) * 0.5 : 0;
      const gy = j > 0 && j < RH - 1 ? (hs[k + RW] - hs[k - RW]) * 0.5 : 0;
      const slope = Math.hypot(gx, gy) / METRES_PER_PX;
      const rocky = Math.max(sstep(h, 300, 700), sstep(slope, 0.12, 0.32)) * (1 - fo * 0.7);
      if (rocky > 0 && look !== 'frost') mixOn(c, look === 'peaks' ? PAL.volcanic : PAL.rock, rocky * 0.8);
      if (rocky > 0.25) mixOn(c, PAL.scree, (grain - 0.5) * 0.3 * rocky);
      const snowLine = look === 'peaks' ? 760 : look === 'frost' ? 120 : 880;
      const snow = sstep(h + (n1 - 0.5) * 180, snowLine, snowLine + 240) * (1 - sstep(slope, 0.5, 0.85) * 0.5);
      if (snow > 0) mixOn(c, PAL.snow, snow);
      // beaches by the sea (not in the marshes or the ice)
      if (landD[k] <= 1.5 && h < 10 && look !== 'frost' && look !== 'mire' && biome !== 'swamp' && open[k - 1] + open[k + 1] + open[k - RW] + open[k + RW] + (landD[k] > 1 ? 1 : 0)) mixOn(c, PAL.sand, 0.7);
      const bx = i > 0 && i < RW - 1 ? (hb[k + 1] - hb[k - 1]) * 0.5 : 0, by = j > 0 && j < RH - 1 ? (hb[k + RW] - hb[k - RW]) * 0.5 : 0;
      shade = shadeAt(bx * 1.6, by * 1.6) * (1 + (shadeAt(gx, gy) - 1) * 0.4) * (1 + crownH * 0.9);
      // the coast: a fine dark ink line
      if (landD[k] <= 1) { mixOn(c, PAL.ink, open[k - 1] || open[k + 1] || open[k - RW] || open[k + RW] ? 0.8 : 0.5); shade = 1; }
      else if (landD[k] < 4) mixOn(c, PAL.rim, 0.14 * (1 - landD[k] / 4)); // a faint light rim inside the coast
    } else if (!open[k]) {
      // a lake (frozen in the north)
      if (fl & 4) mixInto(c, PAL.ice, PAL.snow, grain * 0.35);
      else mixInto(c, PAL.lake, PAL.lakeDeep, sstep(seaD[k], 0.5, 5));
      if (seaD[k] <= 1.01) mixOn(c, PAL.ink, fl & 4 ? 0.22 : 0.4);
    } else {
      // the sea: pale where it is shallow by the shore, deep blue far out
      const d = seaD[k];
      mixInto(c, PAL.shallow, PAL.mid, sstep(d, 0.5, 3.5));
      if (d > 1.5) mixOn(c, PAL.deep, sstep(d, 1.5, 22));
      if (d > 26) mixOn(c, PAL.abyss, sstep(d, 26, 80));
      // the sea is never flat: soft swell
      mixOn(c, PAL.abyss, (fbm2(i / 30, j / 20) - 0.5) * 0.2);
      // ripple lines round every coast (the further out, the fainter)
      const w = (vnoise(i / 24, j / 24) - 0.5) * 1.8;
      for (const [r, a] of [[3, 0.42], [6.2, 0.3], [10.5, 0.2], [16, 0.12]]) {
        const line = 1 - Math.abs(d + w - r) / 0.5;
        if (line > 0) mixOn(c, PAL.foam, line * a);
      }
      if (d <= 1.01) mixOn(c, PAL.foam, 0.38); // surf on the shore
    }
    // the chart's paper shows through everything a little
    const paper = 0.98 + fbm2(i / 110, j / 80) * 0.04 + (grain - 0.5) * 0.025;
    // painted light: slopes facing the sun warm and golden, slopes away from it cool blue
    // (a painter's light, not grey: Mohammed, 2026-12-01, the first map was too dull)
    if (shade > 1) mixOn(c, PAL.sunlit, Math.min(0.35, (shade - 1) * 0.8));
    else if (shade < 1) mixOn(c, PAL.shadow, Math.min(0.4, (1 - shade) * 0.75));
    let r = c[0] * shade, gg = c[1] * shade, b = c[2] * shade;
    // richer colour: pushed away from grey a little
    const lum = r * 0.3 + gg * 0.59 + b * 0.11;
    r = lum + (r - lum) * 1.12; gg = lum + (gg - lum) * 1.12; b = lum + (b - lum) * 1.12;
    const o = k * 4;
    out[o] = r * paper;
    out[o + 1] = gg * paper;
    out[o + 2] = b * paper;
    out[o + 3] = 255;
  }
  return out;
}
