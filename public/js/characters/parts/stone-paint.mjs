// Paints a square "stone sheet" for the Giants' plates: colour, normal and glow images, like a game's
// texture set. Plain maths with no imports, so it runs in a Web Worker (stone-worker.js), on the main
// thread as a fallback, and in the tests.
//
// The stone is split into flat facets (each tilted its own way, so each catches the light on its own),
// with worn bright edges, mineral grain, hairline fractures, slate layers or ore veins, and grooves
// along some facet edges. Magmaborn cracks glow along every edge; rune grooves (straight lines only,
// no letters) glow along a chosen few.
//
// o: { colour, edge: '#rrggbb', strata, speckle: bool, veins: '#rrggbb' | '', cracks: 0 | 1,
//      runes: 0 | 1, facet: cells across, size: pixels, seed,
//      moss: '#rrggbb' | '' (moss grown into the grooves and hollows), frost: bool (hoarfrost) }
// Returns { size, albedo, normal, glow } as RGBA Uint8Arrays (albedo and glow in sRGB).

function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const rgb = (hex) => [1, 3, 5].map((i) => toLin(parseInt(hex.slice(i, i + 2), 16) / 255));

export function paintStone(o) {
  const S = o.size || 512;
  const seed = o.seed || 7.3;
  const rng = (i, k) => hash3(i * 0.731, k * 1.917, seed);
  // value noise from a small table: fast, and the same everywhere
  const T = 64; const tab = new Float32Array(T * T);
  for (let i = 0; i < T * T; i++) tab[i] = rng(i, 11);
  const vn = (x, y) => {
    const xi = Math.floor(x); const yi = Math.floor(y); const xf = x - xi; const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf); const v = yf * yf * (3 - 2 * yf);
    const r0 = (yi & 63) * T; const r1 = ((yi + 1) & 63) * T;
    const a = tab[r0 + (xi & 63)]; const b = tab[r0 + ((xi + 1) & 63)];
    const c = tab[r1 + (xi & 63)]; const d = tab[r1 + ((xi + 1) & 63)];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fb = (x, y) => vn(x, y) * 0.55 + vn(x * 2.03 + 17, y * 2.03) * 0.28 + vn(x * 4.1 + 41, y * 4.1) * 0.17;
  // facets: a jittered grid of cells, each a tilted plane
  const G = o.facet || 11;
  const cx = new Float32Array(G * G); const cy = new Float32Array(G * G);
  const tu = new Float32Array(G * G); const tv = new Float32Array(G * G); const rune = new Uint8Array(G * G);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const k = j * G + i;
    cx[k] = (i + 0.15 + rng(k, 1) * 0.7) / G; cy[k] = (j + 0.15 + rng(k, 2) * 0.7) / G;
    tu[k] = (rng(k, 3) - 0.5) * 1.8; tv[k] = (rng(k, 4) - 0.5) * 1.8;
    rune[k] = rng(k, 5) < 0.4 ? 1 : 0;
  }
  const height = new Float32Array(S * S);
  const albedo = new Uint8Array(S * S * 4); const glow = new Uint8Array(S * S * 4);
  const base = rgb(o.colour); const rimC = rgb(o.edge);
  const vein = o.veins ? rgb(o.veins) : null;
  const moss = o.moss ? rgb(o.moss) : null; const frostC = rgb('#eaf6ff');
  const crackW = 0.006; const runeW = 0.0048; const wearW = 0.006;
  const px = 1 / S;
  for (let y = 0; y < S; y++) {
    const t = (y + 0.5) * px;
    const gj = Math.floor(t * G);
    for (let x = 0; x < S; x++) {
      const s = (x + 0.5) * px;
      const gi = Math.floor(s * G);
      // nearest and second nearest cell
      let d1 = 9; let d2 = 9; let k1 = 0; let k2 = 0;
      for (let dj = -1; dj <= 1; dj++) {
        const jj = gj + dj; if (jj < 0 || jj >= G) continue;
        for (let di = -1; di <= 1; di++) {
          const ii = gi + di; if (ii < 0 || ii >= G) continue;
          const k = jj * G + ii; const dx = s - cx[k]; const dy = t - cy[k]; const d = dx * dx + dy * dy;
          if (d < d1) { d2 = d1; k2 = k1; d1 = d; k1 = k; } else if (d < d2) { d2 = d; k2 = k; }
        }
      }
      // true distance to the straight edge between the two cells
      const ex = cx[k2] - cx[k1]; const ey = cy[k2] - cy[k1]; const el = Math.hypot(ex, ey) || 1;
      const edge = Math.abs(((s - (cx[k1] + cx[k2]) / 2) * ex + (t - (cy[k1] + cy[k2]) / 2) * ey) / el);
      // the facet plane, plus grit; a crisp step where two facets meet
      let h = tu[k1] * (s - cx[k1]) * G * 0.12 + tv[k1] * (t - cy[k1]) * G * 0.12;
      h += (vn(s * 180, t * 180) - 0.5) * 0.03 + (fb(s * 22 + 5, t * 22) - 0.5) * 0.06;
      let band = 0;
      if (o.strata) { const b = t * 34 + fb(s * 6, t * 6) * 2.2; band = b - Math.floor(b); h -= band * 0.05; }
      h *= smooth(0, 0.0025, edge);
      // grooves
      const cw = crackW * (0.45 + 1.1 * vn(s * 14 + 3, t * 14));
      const crack = o.cracks ? 1 - smooth(cw * 0.35, cw, edge) : 0;
      const runeG = o.runes && rune[k1] && rune[k2] ? 1 - smooth(runeW * 0.45, runeW, edge) : 0;
      const groove = crack > runeG ? crack : runeG;
      h -= groove * 0.09;
      // hairline fractures: thin dark wandering lines, here and there
      const fr = Math.abs(fb(s * 6 + 3, t * 6) - 0.5) + smooth(0.45, 0.7, vn(s * 3 + 50, t * 3)) * 0.05;
      const frac = 1 - smooth(0.0012, 0.0045, fr);
      h -= frac * 0.025;
      // moss in the hollows and along the edges; hoarfrost on the high faces
      let mo = 0; let fr2 = 0;
      if (moss) {
        mo = Math.min(1, smooth(0.56, 0.7, fb(s * 8 + 60, t * 8)) + (1 - smooth(0, 0.014, edge)) * 0.85 * smooth(0.35, 0.6, vn(s * 20, t * 20)));
        mo *= 0.75 + 0.25 * vn(s * 300, t * 300);
        h += mo * 0.03 * vn(s * 260 + 9, t * 260);
      }
      if (o.frost) fr2 = smooth(0.5, 0.72, fb(s * 10 + 80, t * 10)) * (0.7 + 0.3 * vn(s * 200, t * 200));
      const p = y * S + x;
      height[p] = h;
      // colour
      const mix = smooth(0.45, 0.85, fb(s * 3, t * 3 + 7)) * 0.55;
      let k = 0.8 + fb(s * 5 + 9, t * 5) * 0.38;
      if (o.speckle) {
        const sp = hash3(x * 1.3, y * 1.7, 2.2); const big = vn(s * 160, t * 160);
        k *= sp > 0.985 || big > 0.93 ? 1.3 : sp < 0.015 || big < 0.06 ? 0.6 : 0.92 + sp * 0.14;
      }
      if (o.strata) k *= 0.86 + 0.2 * band;
      if (!groove) k *= 1 + (1 - smooth(0.0015, wearW, edge)) * 0.3;
      k *= (1 - frac * 0.45) * (1 - groove * 0.75);
      let vv = 0;
      if (vein) { const d = Math.abs(fb(s * 4 + 21, t * 4) - 0.5); if (d < 0.02) vv = smooth(0.02, 0.006, d); }
      for (let ch = 0; ch < 3; ch++) {
        let v = (base[ch] + (rimC[ch] - base[ch]) * mix) * k;
        if (vv) v += (vein[ch] - v) * vv;
        if (mo) v += (moss[ch] * (0.6 + 0.7 * vn(s * 140 + ch, t * 140)) - v) * mo;
        if (fr2) v += (frostC[ch] * (hash3(x, y, 5.5) > 0.992 ? 1.4 : 1) - v) * fr2 * 0.45;
        albedo[p * 4 + ch] = Math.min(255, toSrgb(Math.max(0, v)) * 255);
      }
      albedo[p * 4 + 3] = 255;
      // a soft halo round each glowing groove, as if the light spills onto the stone
      const lit = o.cracks || (o.runes && rune[k1] && rune[k2]) ? 1 - smooth(0, runeW * 3.5, edge) : 0;
      const g8 = Math.min(255, Math.max(groove, lit * 0.35) * 255);
      glow[p * 4] = g8; glow[p * 4 + 1] = g8; glow[p * 4 + 2] = g8; glow[p * 4 + 3] = 255;
    }
  }
  // normal map from the height field
  const normal = new Uint8Array(S * S * 4);
  const kN = 5.5 * S / 256;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const p = y * S + x;
    const hx = height[y * S + Math.min(S - 1, x + 1)] - height[y * S + Math.max(0, x - 1)];
    const hy = height[Math.min(S - 1, y + 1) * S + x] - height[Math.max(0, y - 1) * S + x];
    const nx = -hx * kN; const ny = -hy * kN; const l = Math.hypot(nx, ny, 1);
    normal[p * 4] = (nx / l * 0.5 + 0.5) * 255; normal[p * 4 + 1] = (ny / l * 0.5 + 0.5) * 255;
    normal[p * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; normal[p * 4 + 3] = 255;
  }
  return { size: S, albedo, normal, glow };
}
