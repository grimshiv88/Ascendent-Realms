// Building on your land: pieces placed on a grid of 4 m cells, storey by storey, and ready-made
// buildings that are just sets of those pieces. Shared by the game and the server, so both agree on
// what stands where, what holds it up and what it costs.
import { PLOT, sample, wildLand } from './world-layout.mjs';
import { outline, shapeSpots } from './shapes.mjs';
import { isArtifact, ARTIFACT_NO } from './artifacts.mjs';
import { DISCOVERIES } from './discoveries.mjs';
import { CHEST_IDS, MAX_CHESTS, isChest } from './chests.mjs';

export const CELL = 4;                 // metres a side
export const CELLS_PER_PLOT = PLOT / CELL;
export const STOREY = 3;               // metres from one floor to the next
export const SLAB = 0.3;               // how far a foundation stands above the ground
export const MAX_LEVEL = 7;            // the 8th storey is the highest
export const MAX_PIECES = 4000;        // per player
export const RULER_PIECES = 12000;     // a nation's founder builds a whole walled city
export const COUNTRY_PLOTS = 100;      // own this many plots, all joined up, and you rule a country (castles need one)
// The size of the biggest piece of joined-up land among these plots ({ ix, iz }): plots join when
// they share a side
export function largestTerritory(plots) {
  const left = new Set(plots.map((p) => `${p.ix},${p.iz}`));
  let best = 0;
  for (const start of [...left]) {
    if (!left.has(start)) continue;
    left.delete(start);
    let n = 0;
    const todo = [start];
    while (todo.length) {
      const k = todo.pop();
      n++;
      const [ix, iz] = k.split(',').map(Number);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nk = `${ix + dx},${iz + dz}`;
        if (left.has(nk)) { left.delete(nk); todo.push(nk); }
      }
    }
    best = Math.max(best, n);
  }
  return best;
}
// Is this plot on an island nation? Only an island's Emperor can take land there (discovery.mjs),
// so whoever owns a plot on one rules it. Remembered per plot: the ground under a plot never changes.
const onIsle = new Map();
export function onIslandNation(p) {
  const k = `${p.ix},${p.iz}`;
  if (!onIsle.has(k)) {
    const s = sample((p.ix + 0.5) * PLOT, (p.iz + 0.5) * PLOT, {}, false);
    const id = typeof s.isle === 'string' ? s.isle : s.isle?.id;
    onIsle.set(k, wildLand(id)?.kind === 'island');
  }
  return onIsle.get(k);
}
// A ruler founded a nation: 100+ joined plots, or an island of their own
export const isRuler = (plots) => (plots.length >= COUNTRY_PLOTS && largestTerritory(plots) >= COUNTRY_PLOTS) || plots.some(onIslandNation);
export const RULER_TEXT = `Nation founders only (${COUNTRY_PLOTS}+ joined plots, or an island of your own)`;

// Where a piece sits: on a cell, on a cell's north or west edge, or on a cell's north-west corner.
// `know` is the discovery a character needs before they can build it (see data/discoveries.mjs).
export const PIECES = {
  foundation: { name: 'Foundation', on: 'cell', price: 40, text: 'Stone base on levelled ground. Everything starts here.' },
  floor: { name: 'Floor', on: 'cell', price: 40, text: 'An upper floor. Rest it on walls or pillars below.' },
  wall: { name: 'Wall', on: 'edge', price: 30, text: 'Stands on a floor or foundation, or on a wall below.' },
  door: { name: 'Doorway', on: 'edge', price: 40, text: 'A wall with a way through.' },
  window: { name: 'Window wall', on: 'edge', price: 35, know: 'glass', text: 'A wall with a window.' },
  pillar: { name: 'Pillar', on: 'corner', price: 15, text: 'Holds up floors and roofs without a whole wall.' },
  stairs: { name: 'Stairs', on: 'cell', price: 60, text: 'Up to the next storey. Needs a floor under it.' },
  roof: { name: 'Roof', on: 'cell', price: 45, text: 'Sits on top of the walls of its storey. Add more storeys and roof them again.' },
  anvil: { name: 'Anvil and Forge', on: 'cell', price: 400, know: 'ironwork', text: 'A Blacksmith\'s own anvil, forge and mould. A Blacksmith working here can forge more pieces than anywhere else. Stands on a foundation or floor.' },
  stand: { name: 'Display stand', on: 'cell', price: 50, text: 'A Blacksmith puts a weapon or piece of armour they made on it, so everyone who comes by can see their work and touch it to read about it. Stands on a foundation or floor.' },
  spawn: { name: 'Spawn Beacon', on: 'cell', price: 800, text: 'When you fall, you wake up here instead of back home. One per player. Stands on a foundation or floor.' },
  // fortress and castle walls: stone, thick, and they can stand straight on levelled ground
  stone_wall: { know: 'masonry', name: 'Fortress wall', on: 'edge', price: 55, wall: true, ground: true, text: 'Thick stone. Stands on levelled ground, a foundation, or another wall.' },
  slit_wall: { know: 'masonry', name: 'Arrow-slit wall', on: 'edge', price: 60, wall: true, ground: true, text: 'Fortress wall with a narrow slit to shoot through.' },
  battlement: { know: 'masonry', name: 'Battlements', on: 'edge', price: 35, wall: true, text: 'The notched top of a castle wall. Goes on top of a wall.' },
  gate: { know: 'masonry', name: 'Great gate', on: 'edge', price: 90, wall: true, ground: true, text: 'A wide stone gateway for a fortress or castle wall.' },
  wall_tower: { know: 'masonry', name: 'Wall turret', on: 'corner', price: 70, ground: true, text: 'A thick stone turret where walls meet. Stack them to build a tower.' },
  // fences: light walls round a garden, a field or a camp
  palisade: { name: 'Palisade', on: 'edge', price: 20, wall: true, ground: true, text: 'Sharpened wooden stakes. A cheap wall for a camp or a fort.' },
  fence: { name: 'Wooden fence', on: 'edge', price: 10, wall: true, ground: true, text: 'A low fence for a garden or a field.' },
  iron_fence: { know: 'ironwork', name: 'Iron railings', on: 'edge', price: 30, wall: true, ground: true, text: 'Tall black railings.' },
  // lamps: posts that stand on a corner, on a floor or straight on levelled ground
  lantern: { know: 'lamp', name: 'Lantern post', on: 'corner', price: 60, ground: true, text: 'An oil flame behind glass on an iron post. Lights the ground around it at night.' },
  electric_lamp: { know: 'electricity', name: 'Electric lamp', on: 'corner', price: 150, ground: true, text: 'A tall post with a bright bulb that needs no flame. Lights twice as far as a lantern.' },
  // storage chests: bought in a shop and set down from the Bag (data/chests.mjs), never built in the Builder
  wood_chest: { name: 'Wooden Chest', on: 'cell', price: 0, chest: true, text: 'Your storage chest.' },
  iron_chest: { name: 'Iron-bound Chest', on: 'cell', price: 0, chest: true, text: 'Your storage chest.' },
  strongbox: { name: 'Great Strongbox', on: 'cell', price: 0, chest: true, text: 'Your storage chest.' },
};
// The discoveries these pieces need that `known` (a list of discovery ids) doesn't hold yet
export const unknownFor = (pieces, known) => [...new Set(pieces.flatMap((p) => [PIECES[p.t].know, p.m && MATERIALS[p.m]?.know]).filter((k) => k && !known.includes(k)))];
// The pieces in sections, as the Builder shows them
export const PIECE_GROUPS = [
  ['Floors and roofs', ['foundation', 'floor', 'stairs', 'roof']],
  ['Walls', ['wall', 'door', 'window', 'pillar']],
  ['Fortress and castle', ['stone_wall', 'slit_wall', 'battlement', 'gate', 'wall_tower']],
  ['Fences and lamps', ['palisade', 'fence', 'iron_fence', 'lantern', 'electric_lamp']],
  ['Special', ['anvil', 'stand', 'spawn']],
];
const WALLISH = new Set(Object.keys(PIECES).filter((t) => t === 'wall' || t === 'door' || t === 'window' || PIECES[t].wall));
export const MAX_SPAWNS = 1;
// Builders get a better price on everything they build themselves
export const BUILDER_SHARE = 0.6;

export const pieceCell = (p) => ({ ix: Math.floor(p.x / CELLS_PER_PLOT), iz: Math.floor(p.z / CELLS_PER_PLOT) });
// The plot a piece belongs to: the plot of its cell, or for a wall or pillar on the edge of your
// land, the plot of a cell beside it that `ok(ix, iz)` accepts. null if none is.
export function homePlot(p, ok) {
  const cells = PIECES[p.t].on === 'edge' ? [[p.x, p.z], p.e === 'n' ? [p.x, p.z - 1] : [p.x - 1, p.z]]
    : PIECES[p.t].on === 'corner' ? [[p.x, p.z], [p.x - 1, p.z], [p.x, p.z - 1], [p.x - 1, p.z - 1]] : [[p.x, p.z]];
  for (const [x, z] of cells) { const c = pieceCell({ x, z }); if (ok(c.ix, c.iz)) return c; }
  return null;
}
// one piece per slot: floors and foundations share a cell's floor, the three walls share an edge
const slotOf = (p) => (PIECES[p.t].on === 'edge' ? `e${p.e}` : p.t === 'foundation' || p.t === 'floor' ? 'f' : p.t === 'roof' ? 'r' : p.t === 'stairs' ? 's' : p.t === 'spawn' || p.t === 'anvil' || p.t === 'stand' || PIECES[p.t].chest ? 'p' : 'c');
export const pieceKey = (p) => `${slotOf(p)}:${p.x},${p.z},${p.l}`;

// Is this a well-formed piece? (types, whole numbers, levels in range)
export function validPiece(p) {
  if (!p || !PIECES[p.t] || !Number.isInteger(p.x) || !Number.isInteger(p.z) || !Number.isInteger(p.l)) return false;
  if (p.l < 0 || p.l > MAX_LEVEL || Math.abs(p.x) > 1e6 || Math.abs(p.z) > 1e6) return false;
  if (p.t === 'foundation' && p.l !== 0) return false;
  if (p.t === 'floor' && p.l === 0) return false;
  if (PIECES[p.t].on === 'edge' && p.e !== 'n' && p.e !== 'w') return false;
  if (p.r !== undefined && ![0, 1, 2, 3].includes(p.r)) return false;
  if (p.m !== undefined && !(MAT_BASE[p.t] && MATERIALS[p.m] && p.m !== MAT_BASE[p.t])) return false;
  return true;
}
// keep only the fields that matter
export const cleanPiece = (p) => {
  const q = { t: p.t, x: p.x, z: p.z, l: p.l };
  if (PIECES[p.t].on === 'edge') q.e = p.e;
  if (p.t === 'stairs' || p.t === 'roof') q.r = p.r || 0;
  if (p.u) q.u = p.u;
  if (p.m && MAT_BASE[p.t] && MATERIALS[p.m] && p.m !== MAT_BASE[p.t]) q.m = p.m;
  if (PIECES[p.t].chest && Number.isInteger(p.c)) q.c = p.c; // (the chest's number, see placeChest)
  return q;
};

// Which pieces stand. `ground(ix, iz)` says whether a plot is yours and levelled.
// Everything must connect down, piece by piece, to a foundation on levelled ground.
// Returns the pieces that would fall.
export function unsupported(pieces, ground) {
  const at = new Map(pieces.map((p) => [pieceKey(p), p]));
  const has = (k) => at.has(k) && held.has(k);
  const held = new Set();
  const floorAt = (x, z, l) => `f:${x},${z},${l}`;
  const edgeKeys = (x, z, l) => [`en:${x},${z},${l}`, `en:${x},${z + 1},${l}`, `ew:${x},${z},${l}`, `ew:${x + 1},${z},${l}`];
  const cornerKeys = (x, z, l) => [`c:${x},${z},${l}`, `c:${x + 1},${z},${l}`, `c:${x},${z + 1},${l}`, `c:${x + 1},${z + 1},${l}`];
  const near = (x, z) => [[x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]];
  const onGround = (x, z) => { const c = pieceCell({ x, z }); return ground(c.ix, c.iz); };
  function standing(p) {
    const { x, z, l } = p;
    switch (p.t) {
      case 'foundation': { const c = pieceCell(p); return ground(c.ix, c.iz); }
      case 'floor':
        return edgeKeys(x, z, l - 1).some(has) || cornerKeys(x, z, l - 1).some(has) || near(x, z).some(([a, b]) => has(floorAt(a, b, l)));
      case 'pillar': case 'wall_tower': case 'lantern': case 'electric_lamp':
        return [[x, z], [x - 1, z], [x, z - 1], [x - 1, z - 1]].some(([a, b]) => has(floorAt(a, b, l)) || (l === 0 && PIECES[p.t].ground && onGround(a, b))) || has(`c:${x},${z},${l - 1}`);
      case 'stairs': return has(floorAt(x, z, l)) || has(`s:${x},${z},${l - 1}`);
      case 'spawn': case 'anvil': case 'stand': case 'wood_chest': case 'iron_chest': case 'strongbox': return has(floorAt(x, z, l));
      case 'roof':
        return edgeKeys(x, z, l).some(has) || cornerKeys(x, z, l).some(has) || near(x, z).some(([a, b]) => has(`r:${a},${b},${l}`));
      default: {
        if (!WALLISH.has(p.t)) return false;
        const other = p.e === 'n' ? [x, z - 1] : [x - 1, z];
        // battlements only crown a wall; the rest stand on a floor, a wall below, or (fortress walls
        // and fences) straight on levelled ground
        if (p.t === 'battlement') return has(`e${p.e}:${x},${z},${l - 1}`);
        return has(floorAt(x, z, l)) || has(floorAt(other[0], other[1], l)) || has(`e${p.e}:${x},${z},${l - 1}`)
          || (l === 0 && !!PIECES[p.t].ground && (onGround(x, z) || onGround(other[0], other[1])));
      }
    }
  }
  // keep going until nothing new stands
  let grew = true;
  while (grew) {
    grew = false;
    for (const [k, p] of at) if (!held.has(k) && standing(p)) { held.add(k); grew = true; }
  }
  return pieces.filter((p) => !held.has(pieceKey(p)));
}

// Two pieces that can't share a spot (a roof where the next floor goes)
export function clashes(pieces) {
  const keys = new Set(pieces.map(pieceKey));
  return pieces.filter((p) => p.t === 'floor' && keys.has(`r:${p.x},${p.z},${p.l - 1}`));
}

// ---------- ready-made buildings ----------
// Each is drawn on a w × d grid of cells facing south (its door on the south side), then turned.
function box(w, d, levels, { doors = [[Math.floor(w / 2), d, 'n']], windows = true, stairsAt = [0, 0], roof = true } = {}) {
  const out = [];
  for (let l = 0; l < levels; l++) {
    for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) out.push({ t: l ? 'floor' : 'foundation', x, z, l });
    for (let x = 0; x < w; x++) {
      out.push({ t: windows && l && x % 2 ? 'window' : 'wall', x, z: 0, l, e: 'n' });
      const door = l === 0 && doors.some(([dx, dz]) => dx === x && dz === d);
      out.push({ t: door ? 'door' : windows && x % 2 ? 'window' : 'wall', x, z: d, l, e: 'n' });
    }
    for (let z = 0; z < d; z++) {
      out.push({ t: windows && z % 2 ? 'window' : 'wall', x: 0, z, l, e: 'w' });
      out.push({ t: windows && z % 2 ? 'window' : 'wall', x: w, z, l, e: 'w' });
    }
    if (l < levels - 1) out.push({ t: 'stairs', x: stairsAt[0], z: stairsAt[1], l, r: 0 });
  }
  if (roof) for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) out.push({ t: 'roof', x, z, l: levels - 1, r: 0 });
  // stairs and the floor above them can't both be there: leave a hole over the stairs
  return out.filter((p) => !(p.t === 'floor' && out.some((s) => s.t === 'stairs' && s.x === p.x && s.z === p.z && s.l === p.l - 1)));
}
// W cells across; curtain walls `wallH` storeys with a gate in the south, a corner tower `towerW`
// cells wide and `towerH` storeys tall at each corner, and a keep `keepW` across and `keepH` high
function castle({ W = 10, wallH = 3, towerW = 2, towerH = 5, keepW = 4, keepH = 4 } = {}) {
  const out = [];
  for (let x = 0; x < W; x++) for (let z = 0; z < W; z++) out.push({ t: 'foundation', x, z, l: 0 });
  for (let l = 0; l < wallH; l++) {
    for (let i = 0; i < W; i++) {
      out.push({ t: 'wall', x: i, z: 0, l, e: 'n' });
      out.push({ t: l === 0 && (i === W / 2 - 1 || i === W / 2) ? 'door' : 'wall', x: i, z: W, l, e: 'n' });
      out.push({ t: 'wall', x: 0, z: i, l, e: 'w' });
      out.push({ t: 'wall', x: W, z: i, l, e: 'w' });
    }
  }
  const T = W - towerW;
  for (const [tx, tz] of [[0, 0], [T, 0], [0, T], [T, T]]) {
    for (const p of box(towerW, towerW, towerH, { doors: [], windows: true, stairsAt: [0, 0] })) out.push({ ...p, x: p.x + tx, z: p.z + tz });
  }
  const k0 = (W - keepW) / 2, mid = Math.floor(keepW / 2);
  for (const p of box(keepW, keepW, keepH, { doors: [[mid - 1, keepW], [mid, keepW]], windows: true, stairsAt: [0, 0] })) out.push({ ...p, x: p.x + k0, z: p.z + k0 });
  // one piece per spot (towers and walls overlap at the corners)
  const seen = new Map();
  for (const p of out) seen.set(pieceKey(p), p);
  return [...seen.values()];
}
// `n` narrow houses side by side, sharing their walls, each with its own door and stairs
function rowHouses(n = 3) {
  const seen = new Map();
  for (let i = 0; i < n; i++) for (const p of box(3, 4, 2, { doors: [[1, 4]], stairsAt: [0, 0] })) seen.set(pieceKey({ ...p, x: p.x + i * 3 }), { ...p, x: p.x + i * 3 });
  return [...seen.values()];
}
// A Dragon Roost: an open hall `h` storeys high, `w` × `d` cells, roofed, with a solid back wall
// and pillars along the other three sides, so a dragon or wyvern can walk or fly straight in
function roost(w, d, h) {
  const out = [];
  for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) out.push({ t: 'foundation', x, z, l: 0 });
  for (let l = 0; l < h; l++) {
    for (let x = 0; x < w; x++) out.push({ t: 'wall', x, z: 0, l, e: 'n' });
    for (let x = 0; x <= w; x += 2) out.push({ t: 'pillar', x, z: d, l });
    for (let z = 2; z < d; z += 2) for (const x of [0, w]) out.push({ t: 'pillar', x, z, l });
    if (w % 2) out.push({ t: 'pillar', x: w, z: d, l });
  }
  for (let x = 0; x < w; x++) for (let z = 0; z < d; z++) out.push({ t: 'roof', x, z, l: h - 1, r: 0 });
  const seen = new Map();
  for (const q of out) seen.set(pieceKey(q), q);
  return [...seen.values()];
}
// A straight run of wall `n` cells long along the north edge: `rows` is the piece for each storey
// from the ground up; `turrets` puts a Wall turret at each end, as tall as the wall
function wallRun(n, rows, { turrets = false, middle = null } = {}) {
  const out = [];
  rows.forEach((t, l) => { for (let x = 0; x < n; x++) out.push({ t: l === 0 && middle && x === Math.floor(n / 2) ? middle : t, x, z: 0, l, e: 'n' }); });
  if (turrets) for (let l = 0; l < rows.length; l++) for (const x of [0, n]) out.push({ t: 'wall_tower', x, z: 0, l });
  return out;
}
// A square of wall `n` cells across with a gate in the middle of the south side
function ring(n, t, gate) {
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ t, x: i, z: 0, l: 0, e: 'n' });
    out.push({ t: i === Math.floor(n / 2) ? gate : t, x: i, z: n, l: 0, e: 'n' });
    out.push({ t, x: 0, z: i, l: 0, e: 'w' });
    out.push({ t, x: n, z: i, l: 0, e: 'w' });
  }
  return out;
}
// Sizes a design comes in, smallest first: { size: [w, d], pieces }. `boxes` makes them from
// [w, d, storeys]; `opts(w, d)` gives box() its doors and so on for each size.
const boxes = (dims, opts = () => ({})) => dims.map(([w, d, l]) => ({ size: [w, d], pieces: () => box(w, d, l, opts(w, d)) }));
const runs = (lens, rows, o) => lens.map((n) => ({ size: [n, 1], pieces: () => wallRun(n, rows, o) }));
const halfDoors = (w, d) => ({ doors: w >= 4 ? [[w / 2 - 1, d], [w / 2, d]].map(([x, z]) => [Math.floor(x), z]) : [[Math.floor(w / 2), d]] });
function stoneFort(n) {
  return [...ring(n, 'stone_wall', 'gate'), ...ring(n, 'stone_wall', 'stone_wall').map((p) => ({ ...p, l: 1 })), ...ring(n, 'battlement', 'battlement').map((p) => ({ ...p, l: 2 })),
    ...[[0, 0], [n, 0], [0, n], [n, n]].flatMap(([x, z]) => [0, 1, 2, 3].map((l) => ({ t: 'wall_tower', x, z, l })))];
}
// `def`: which size a design starts on (and the one a nation's Head Office looks for in a castle)
export const BUILDINGS = {
  hut: { name: 'Hut', def: 0, sizes: boxes([[2, 2, 1], [3, 2, 1], [3, 3, 1]], () => ({ windows: false })), text: 'One small room. A start.' },
  cottage: { name: 'Cottage', def: 0, sizes: boxes([[3, 3, 1], [4, 3, 1], [5, 4, 1]]), text: 'A snug home with windows.' },
  house: { name: 'House', def: 0, sizes: boxes([[3, 4, 2], [4, 4, 2], [5, 5, 2], [5, 6, 3]]), text: 'Storeys with stairs between them.' },
  manor: { name: 'Manor', def: 0, sizes: boxes([[5, 5, 3], [6, 6, 3], [8, 7, 3], [10, 8, 4]], (w, d) => ({ doors: [[Math.floor(w / 2), d]] })), text: 'Grand storeys for a great family.' },
  row_houses: { name: 'Row of houses', def: 1, sizes: [2, 3, 4, 5].map((n) => ({ size: [3 * n, 4], pieces: () => rowHouses(n) })), text: 'Two-storey houses side by side, each with its own door. Quick streets for a new city.' },
  shop: { name: 'Shop', def: 0, sizes: boxes([[4, 3, 1], [5, 4, 1], [6, 4, 2]], halfDoors), text: 'A wide front with two doors.' },
  smithy: { name: 'Smithy', size: [3, 3], pieces: () => [...box(3, 3, 1, { doors: [[0, 3], [1, 3], [2, 3]], windows: false }), { t: 'anvil', x: 1, z: 1, l: 0 }, { t: 'stand', x: 0, z: 2, l: 0 }, { t: 'stand', x: 2, z: 2, l: 0 }], text: 'Open to the street, with an anvil and forge inside, and two display stands at the front to show off your work.' },
  // places for your creatures: `rest` is which of them rest there ('steed': horses, camels and
  // donkeys; 'beast': dragons and wyverns; 'small': small pets), and the Pets window names it
  barn: { name: 'Barn', def: 0, sizes: boxes([[4, 5, 2], [5, 6, 2], [6, 8, 2]], (w, d) => ({ doors: [[Math.floor(w / 2) - 1, d], [Math.floor(w / 2), d]], windows: false })), rest: ['steed'], text: 'Tall and wide, for creatures and crops. Your Galemanes, Dunestriders and Packlings can rest in it.' },
  stable: { name: 'Stable', def: 1, sizes: boxes([[4, 3, 1], [6, 3, 1], [8, 4, 1]], (w, d) => ({ doors: Array.from({ length: w }, (_, x) => [x, d]), windows: false })), rest: ['steed'], text: 'A row of stalls, each open to the yard. Your Galemanes, Dunestriders and Packlings rest here.' },
  kennel: { name: 'Kennel', def: 0, sizes: boxes([[2, 2, 1], [3, 2, 1]], () => ({ windows: false })), rest: ['small'], text: 'A snug shelter for small pets, ready for when you have one.' },
  dragon_roost: { name: 'Dragon Roost', def: 1, sizes: [[4, 3, 3], [6, 5, 4], [8, 6, 5]].map(([w, d, h]) => ({ size: [w, d], pieces: () => roost(w, d, h) })), rest: ['beast'], text: 'A great open hall, roofed and walled at the back, tall enough for a dragon to fly straight in. Your dragons and wyverns rest here (small size: wyverns only).' },
  market_hall: { name: 'Market hall', def: 1, sizes: [4, 6, 8, 10].map((w) => ({ size: [w, 4], pieces: () => box(w, 4, 1, { doors: Array.from({ length: w }, (_, x) => [x, 4]), windows: false }) })), text: 'A long hall open to the street all along its front, for stalls.' },
  inn: { name: 'Inn', def: 1, sizes: boxes([[4, 4, 2], [5, 4, 3], [6, 5, 3], [7, 6, 4]], (w, d) => ({ doors: [[Math.floor(w / 2), d]] })), text: 'A hall for food and drink below, rooms to rent above.' },
  town_hall: { name: 'Town hall', ruler: true, def: 1, sizes: boxes([[5, 4, 2], [6, 5, 3], [8, 6, 3], [10, 8, 4]], halfDoors), text: 'Where your city is run, over the main square. Only for a nation\'s founder.' },
  // walls and defences
  fence_run: { name: 'Fence', def: 1, sizes: runs([3, 5, 8, 12], ['fence']), text: 'A low wooden fence.' },
  railings: { name: 'Iron railings', def: 1, sizes: runs([3, 5, 8, 12], ['iron_fence']), text: 'Tall black railings.' },
  palisade_run: { name: 'Palisade', def: 1, sizes: runs([3, 5, 8, 12], ['palisade']), text: 'Sharpened stakes.' },
  fortress_wall: { name: 'Fortress wall', def: 1, sizes: runs([3, 5, 8, 12], ['stone_wall', 'stone_wall', 'battlement'], { turrets: true }), text: 'A wall two storeys high, with battlements and a turret at each end.' },
  castle_wall: { name: 'Castle wall', def: 1, sizes: runs([3, 5, 8, 12], ['stone_wall', 'slit_wall', 'stone_wall', 'battlement'], { turrets: true }), text: 'A great wall three storeys high, with arrow slits, battlements and turrets.' },
  gatehouse: { name: 'Gatehouse', def: 0, sizes: [3, 5].map((n) => ({ size: [n, 1], pieces: () => wallRun(n, ['stone_wall', 'slit_wall', 'battlement'], { turrets: true, middle: 'gate' }) })), text: 'A great gate in a wall, between two turrets.' },
  // towers and forts
  tower: { name: 'Watchtower', def: 1, sizes: boxes([[2, 2, 3], [2, 2, 4], [3, 3, 5], [3, 3, 6]]), text: 'Storeys to see far across your land.' },
  turret: { name: 'Turret', def: 1, sizes: [2, 4, 6].map((h) => ({ size: [1, 1], pieces: () => Array.from({ length: h }, (_, l) => ({ t: 'wall_tower', x: 0, z: 0, l })) })), text: 'A lone turret. Put one where two walls meet.' },
  fort: { name: 'Wooden fort', def: 0, sizes: [6, 8, 10].map((n) => ({ size: [n, n], pieces: () => [...ring(n, 'palisade', 'gate'), ...box(2, 2, 3).map((p) => ({ ...p, x: p.x + 1, z: p.z + 1 }))] })), text: 'A ring of stakes with a gate, and a watchtower inside.' },
  stone_keep: { name: 'Stone fort', def: 0, sizes: [8, 10, 12].map((n) => ({ size: [n, n], pieces: () => stoneFort(n) })), text: 'Two-storey walls with battlements, a gate and four turrets. Build your own keep inside.' },
  // a nation's castles
  castle: { name: 'Castle', ruler: true, def: 1, sizes: [
    { W: 8, wallH: 3, towerW: 2, towerH: 4, keepW: 4, keepH: 3 }, { W: 10 }, { W: 12, wallH: 3, towerW: 2, towerH: 5, keepW: 4, keepH: 5 },
  ].map((o) => ({ size: [o.W, o.W], pieces: () => castle(o) })), text: 'Walls, towers and a keep. Only for a nation\'s founder.' },
  great_castle: { name: 'Great castle', ruler: true, def: 1, sizes: [
    { W: 14, wallH: 4, towerW: 3, towerH: 6, keepW: 6, keepH: 5 }, { W: 16, wallH: 4, towerW: 3, towerH: 7, keepW: 6, keepH: 6 }, { W: 20, wallH: 5, towerW: 3, towerH: 8, keepW: 8, keepH: 7 },
  ].map((o) => ({ size: [o.W, o.W], pieces: () => castle(o) })), text: 'Towering walls, tall corner towers and a great keep. Only for a nation\'s founder.' },
  shrine: { name: 'Spawn Beacon', size: [1, 1], pieces: () => [{ t: 'foundation', x: 0, z: 0, l: 0 }, { t: 'spawn', x: 0, z: 0, l: 0 }], text: 'Wake up here when you fall, instead of back home. Only one.' },
};
// The resting places for creatures built on your plots: [{ name, rest, x, z, plots }], `rest` being
// which creatures rest there, x, z the middle of the building (world metres) and `plots` the keys
// ("ix,iz") of the plots it stands on (a building can stand across two or more)
export function restPlaces(plots) {
  const found = new Map();
  for (const pl of plots) for (const p of pl.pieces || []) if (p.t === 'foundation' && BUILDINGS[p.b]?.rest) found.set(`${p.x},${p.z}`, p);
  const out = [], used = new Set();
  for (const [k0, p0] of found) {
    if (used.has(k0)) continue;
    // its foundations: the joined-up ones of the same building
    const todo = [p0], cells = [];
    used.add(k0);
    while (todo.length) {
      const p = todo.pop();
      cells.push(p);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = `${p.x + dx},${p.z + dz}`, q = found.get(k);
        if (q && q.b === p0.b && !used.has(k)) { used.add(k); todo.push(q); }
      }
    }
    const mid = (f) => (cells.reduce((a, c) => a + f(c), 0) / cells.length + 0.5) * CELL;
    const b = BUILDINGS[p0.b];
    out.push({ name: b.name, rest: b.rest, x: mid((c) => c.x), z: mid((c) => c.z), plots: new Set(cells.map((c) => { const h = pieceCell(c); return `${h.ix},${h.iz}`; })) });
  }
  return out;
}
// Your buildings on your own land, for the world map and the minimap: [{ name, x, z, fort }], one for
// each joined-up group of pieces, at the piece nearest its middle (world metres). Fences, lamps and
// chests on their own are not buildings, nor is a bare run of wall. The name is the ready-made
// building it was (see placeBuilding), else a guess from its pieces; `fort` for walls and castles.
const NEIGHBOURS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const LOOSE = new Set(['fence', 'palisade', 'iron_fence', 'lantern', 'electric_lamp']);
const FORTS = new Set(['castle', 'great_castle', 'fort', 'stone_keep', 'fortress_wall', 'castle_wall', 'gatehouse', 'turret', 'tower', 'palisade_run']);
export function myBuildings(plots) {
  const at = new Map();
  for (const pl of plots) for (const p of pl.pieces || []) {
    if (LOOSE.has(p.t) || !PIECES[p.t] || PIECES[p.t].chest) continue;
    const k = `${p.x},${p.z}`;
    if (!at.has(k)) at.set(k, []);
    at.get(k).push(p);
  }
  const out = [], used = new Set();
  for (const k0 of at.keys()) {
    if (used.has(k0)) continue;
    used.add(k0);
    const todo = [k0], keys = [], pieces = [];
    while (todo.length) {
      const k = todo.pop();
      keys.push(k); pieces.push(...at.get(k));
      const [x, z] = k.split(',').map(Number);
      for (const [dx, dz] of NEIGHBOURS4) { const n = `${x + dx},${z + dz}`; if (at.has(n) && !used.has(n)) { used.add(n); todo.push(n); } }
    }
    const has = (t) => pieces.some((p) => p.t === t);
    if (!has('foundation') && !has('wall_tower')) continue; // (a bare wall, or a lone piece)
    // what it was built as: the most common ready-made building among its pieces
    const count = {};
    for (const p of pieces) if (BUILDINGS[p.b]) count[p.b] = (count[p.b] || 0) + 1;
    const type = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
    const floor = pieces.filter((p) => p.t === 'foundation').length, high = Math.max(...pieces.map((p) => p.l));
    const name = type ? BUILDINGS[type].name
      : has('anvil') ? 'Smithy'
      : has('spawn') && keys.length <= 2 ? 'Spawn Beacon'
      : has('wall_tower') && has('battlement') && floor >= 16 ? 'Castle'
      : has('wall_tower') && !floor ? 'Fortress wall'
      : high >= 3 && keys.length <= 9 ? 'Watchtower'
      : 'Building';
    const cells = keys.map((k) => k.split(',').map(Number));
    const mx = cells.reduce((a, c) => a + c[0], 0) / cells.length, mz = cells.reduce((a, c) => a + c[1], 0) / cells.length;
    let best = cells[0];
    for (const c of cells) if (Math.hypot(c[0] - mx, c[1] - mz) < Math.hypot(best[0] - mx, best[1] - mz)) best = c;
    out.push({ name, x: (best[0] + 0.5) * CELL, z: (best[1] + 0.5) * CELL, fort: FORTS.has(type) || ['Castle', 'Fortress wall', 'Watchtower'].includes(name) });
  }
  return out;
}
// Of those, the ones on one plot, by kind of creature: { steed: { name, x, z }, beast: ... } (the first of each)
export function restsOn(places, ix, iz) {
  const out = {};
  for (const r of places) if (r.plots.has(`${ix},${iz}`)) for (const kind of r.rest) out[kind] ||= { name: r.name, x: r.x, z: r.z };
  return out;
}
// What it can be built of (the first is what it starts on). A building's walls, floors and roof all
// take the material; fences, railings and stakes are what they are.
const HOUSE_MATS = ['wood', 'brick', 'stone', 'marble'], STONE_MATS = ['stone', 'brick', 'marble'];
for (const [id, b] of Object.entries(BUILDINGS)) {
  if (!b.sizes) { b.sizes = [{ size: b.size, pieces: b.pieces }]; b.def = 0; }
  b.size = b.sizes[b.def].size;
  b.pieces = b.sizes[b.def].pieces;
  b.mats = ['fence_run', 'railings', 'palisade_run', 'fort', 'shrine', 'smithy'].includes(id) ? ['wood']
    : ['fortress_wall', 'castle_wall', 'gatehouse', 'turret', 'stone_keep', 'castle', 'great_castle'].includes(id) ? STONE_MATS : HOUSE_MATS;
}
// The names of the sizes, by how many a design has
export const SIZE_NAMES = { 1: ['One size'], 2: ['Small', 'Large'], 3: ['Small', 'Medium', 'Large'], 4: ['Small', 'Medium', 'Large', 'Grand'] };
export const sizeName = (type, s) => SIZE_NAMES[BUILDINGS[type].sizes.length][s];
// Materials: what each costs next to wood, and the discovery it needs
export const MATERIALS = {
  wood: { name: 'Wood and plaster', price: 1, text: 'Timber frame and plaster. The cheapest.' },
  brick: { name: 'Brick', price: 1.5, know: 'kiln', text: 'Fired red brick: warm and strong.' },
  stone: { name: 'Stone', price: 1.8, know: 'masonry', text: 'Cut grey stone, thick and hard to break.' },
  marble: { name: 'Marble', price: 3.5, know: 'masonry', text: 'Gleaming white marble, for the grandest buildings.' },
};
const okSize = (type, s) => Number.isInteger(s) && s >= 0 && s < BUILDINGS[type].sizes.length;
export const sizeOrDef = (type, s) => (okSize(type, s) ? s : BUILDINGS[type].def);
export const matOrDef = (type, m) => (BUILDINGS[type].mats.includes(m) ? m : BUILDINGS[type].mats[0]);
// The ready buildings in sections, as the Builder shows them
export const BUILDING_GROUPS = [
  ['Houses', ['hut', 'cottage', 'house', 'manor', 'row_houses']],
  ['Shops and work', ['shop', 'smithy', 'market_hall', 'inn']],
  ['For your creatures', ['barn', 'stable', 'kennel', 'dragon_roost']],
  ['Walls and fences', ['fence_run', 'railings', 'palisade_run', 'fortress_wall', 'castle_wall', 'gatehouse']],
  ['Towers and forts', ['tower', 'turret', 'fort', 'stone_keep']],
  ['Castles', ['castle', 'great_castle', 'town_hall']],
  ['Special', ['shrine']],
];

// The discoveries a ready-made building needs: those of every piece in it, and of its material
const needsOf = new Map();
export function buildingNeeds(type, s, m) {
  const k = `${type}:${sizeOrDef(type, s)}:${matOrDef(type, m)}`;
  if (!needsOf.has(k)) needsOf.set(k, unknownFor(placeBuilding(type, 0, 0, 0, s, m), []));
  return needsOf.get(k);
}

// A ready-made building's pieces placed with its north-west corner on cell (x, z), turned `r`
// quarter turns, in size `s` (an index into its sizes) and material `m`
export function placeBuilding(type, x, z, r = 0, s, m) {
  const b = BUILDINGS[type];
  const o = b.sizes[sizeOrDef(type, s)];
  const [w, d] = o.size;
  m = matOrDef(type, m);
  return o.pieces().map((p) => {
    const q = { ...p };
    let { x: px, z: pz } = p;
    let e = p.e;
    for (let i = 0; i < r; i++) {
      // a quarter turn clockwise in a (w, d) box: (x, z) -> (D - z, x) where D is the depth so far
      const D = i % 2 ? w : d;
      if (PIECES[p.t].on === 'edge') {
        if (e === 'n') { [px, pz] = [D - pz, px]; e = 'w'; } else { [px, pz] = [D - pz - 1, px]; e = 'n'; }
      } else if (PIECES[p.t].on === 'corner') { [px, pz] = [D - pz, px]; } else { [px, pz] = [D - pz - 1, px]; }
    }
    q.x = px + x; q.z = pz + z;
    if (e) q.e = e;
    if (q.r !== undefined) q.r = (q.r + r) % 4;
    if (MAT_BASE[q.t] && m !== MAT_BASE[q.t]) q.m = m;
    // (which building it is, on its foundations and turrets: so the land knows a creature can rest
    // there, and the map can name it; hand-placed pieces never carry it, see cleanPiece)
    if (q.t === 'foundation' || q.t === 'wall_tower') q.b = type;
    return q;
  });
}
export const buildingSize = (type, r = 0, s) => { const [w, d] = BUILDINGS[type].sizes[sizeOrDef(type, s)].size; return r % 2 ? [d, w] : [w, d]; };

// The pieces that take a material, and what they are made of when no material is chosen
const MAT_BASE = Object.fromEntries([...['foundation', 'floor', 'wall', 'door', 'window', 'pillar', 'stairs', 'roof'].map((t) => [t, 'wood']),
  ...['stone_wall', 'slit_wall', 'battlement', 'gate', 'wall_tower'].map((t) => [t, 'stone'])]);
// a piece's price in its material (brick costs more than wood, and less than stone)
const piecePrice = (p) => PIECES[p.t].price * (p.m ? MATERIALS[p.m].price / MATERIALS[MAT_BASE[p.t]].price : 1);
const piecesPrice = (pieces) => Math.round(pieces.reduce((a, p) => a + piecePrice(p), 0));
// Building piece by piece in the Builder View
export const piecesCost = (pieces, cls) => Math.round(piecesPrice(pieces) * (cls === 'builder' ? BUILDER_SHARE : 1));
// Taking pieces down costs too: about a third of what they cost to build (at least 1 Copper each)
export const REMOVE_SHARE = 0.3;
export const removeCost = (pieces, cls) => pieces.length ? Math.max(pieces.length, Math.round(piecesCost(pieces, cls) * REMOVE_SHARE)) : 0;

// A ready-made building costs very different amounts depending on who puts it up:
//  - 'hire': post a quest for a builder; they take a while, but it's the fair price
//  - 'self': raise it at once from the Builder View. A Builder does this cheaper than hiring;
//    anyone else pays a fortune for it
// The design, its size and its material all change the price.
export const READY_MARKUP = 6;
// A hired builder knows every craft and brings the materials. So when you haven't discovered
// what a building needs yet (Stone cutting, the kiln...), you can still hire one to raise it,
// for MASTER_FEE× the usual hire price. Raising it yourself still needs the discovery.
// Pass `known` (your discoveries) to get the price you would really pay.
export const MASTER_FEE = 1.5;
const hirePrice = (base, lacks) => (lacks.length ? Math.round(base * MASTER_FEE) : base);
export function buildingCost(type, cls, how, s, m, known) {
  const base = piecesPrice(placeBuilding(type, 0, 0, 0, s, m));
  if (how === 'hire') return known ? hirePrice(base, buildingNeeds(type, s, m).filter((k) => !known.includes(k))) : base;
  return Math.round(base * (cls === 'builder' ? 0.7 : READY_MARKUP));
}
// how long a hired builder takes: a minute for every 12 pieces, at least 2
export const minutesFor = (n) => Math.max(2, Math.ceil(n / 12));
export const hireMinutes = (type, s) => minutesFor(BUILDINGS[type].sizes[sizeOrDef(type, s)].pieces().length);

// ---------- walls drawn in a shape ----------
// A nation's founder picks a shape, presses and pulls it out to the size they want, and a whole wall
// goes up along it: every storey, battlements on top, a turret at each point and a great gate in the
// south. It is priced like a ready building, so the bigger it is drawn, the more it costs.
export const WALL_STYLES = {
  palisade: { name: 'Palisade', rows: ['palisade'], towers: false, mats: ['wood'], text: 'Sharpened stakes. Cheap and quick.' },
  fortress: { name: 'Fortress wall', rows: ['stone_wall', 'stone_wall', 'battlement'], towers: true, mats: ['stone', 'brick', 'marble'], text: 'Two storeys with battlements and turrets.' },
  castle: { name: 'Castle wall', rows: ['stone_wall', 'slit_wall', 'stone_wall', 'battlement'], towers: true, mats: ['stone', 'brick', 'marble'], text: 'Three storeys with arrow slits, battlements and turrets.' },
};
// the ready shapes, and 'free': a wall drawn by hand along any path (`path`, a list of points)
export const WALL_SHAPES = ['square', 'circle', 'triangle', 'pentagon', 'hexagon', 'octagon', 'star', 'free'];
export const MAX_WALL = 2400; // pieces in one drawn wall
export const WALL_REACH = 300; // cells from where you press to where you let go (1.2 km)
export const MAX_PATH = 400;  // points in a wall drawn by hand
const okPoint = (p) => p && Number.isFinite(p.u) && Number.isFinite(p.v) && Math.abs(p.u) < 1e6 && Math.abs(p.v) < 1e6;
const okPath = (path) => Array.isArray(path) && path.length >= 2 && path.length <= MAX_PATH && path.every(okPoint);
// The line a wall follows: a ready shape's outline, or the path drawn by hand
function wallLine(w) {
  if (w?.kind === 'free') return okPath(w.path) ? w.path.map((p) => ({ u: p.u, v: p.v })) : null;
  return WALL_SHAPES.includes(w?.kind) && okPoint(w.a) && okPoint(w.b) ? outline(w.kind, w.a, w.b) : null;
}
// How big a drawn wall is: metres along it, and the ground a closed shape closes in (m²)
export function wallSize(w) {
  const pts = wallLine(w) || [];
  let round = 0, area = 0;
  for (let i = 1; i < pts.length; i++) {
    round += Math.hypot(pts[i].u - pts[i - 1].u, pts[i].v - pts[i - 1].v);
    area += pts[i - 1].u * pts[i].v - pts[i].u * pts[i - 1].v;
  }
  return { round: Math.round(round * CELL), area: w?.kind === 'free' ? 0 : Math.round(Math.abs(area / 2) * CELL * CELL) };
}
// Every piece of a drawn wall ({ kind, a, b } or { kind: 'free', path }, style, m), a column at a
// time: { spot, pieces }. A shape gets its great gate in the middle of its south side; a wall drawn
// by hand gets it halfway along.
export function shapedWall(w) {
  const st = WALL_STYLES[w?.style];
  const pts = wallLine(w);
  if (!st || !pts) return [];
  const m = st.mats.includes(w.m) ? w.m : st.mats[0];
  const free = w.kind === 'free';
  let edges;
  if (free) {
    const seen = new Map();
    for (let i = 1; i < pts.length; i++) for (const e of shapeSpots('line', pts[i - 1], pts[i], 'edge')) { const k = `${e.x},${e.z},${e.e}`; if (!seen.has(k)) seen.set(k, e); }
    edges = [...seen.values()];
  } else edges = shapeSpots(w.kind, w.a, w.b, 'edge');
  if (!edges.length) return [];
  let gate;
  if (free) gate = edges[Math.floor(edges.length / 2)];
  else {
    const south = edges.filter((s) => s.e === 'n');
    const zMax = Math.max(...south.map((s) => s.z));
    const row = south.filter((s) => s.z === zMax).sort((p, q) => p.x - q.x);
    gate = row[Math.floor(row.length / 2)];
  }
  const dress = (p) => (MAT_BASE[p.t] && m !== MAT_BASE[p.t] ? { ...p, m } : p);
  const cols = edges.map((s) => ({ spot: s, pieces: st.rows.map((t, l) => dress({ t: l === 0 && s === gate ? 'gate' : t, x: s.x, z: s.z, l, e: s.e })) }));
  if (st.towers) {
    // turrets at the shape's points; round a circle or along a drawn wall, one every eight cells or so
    let tp;
    if (free) {
      tp = [pts[0]];
      let run = 0;
      for (let i = 1; i < pts.length; i++) { run += Math.hypot(pts[i].u - pts[i - 1].u, pts[i].v - pts[i - 1].v); if (run >= 8) { tp.push(pts[i]); run = 0; } }
      tp.push(pts[pts.length - 1]);
    } else {
      tp = pts.slice(0, -1);
      if (w.kind === 'circle') { const every = Math.max(1, Math.round(tp.length / Math.max(4, Math.round(edges.length / 8)))); tp = tp.filter((_, i) => i % every === 0); }
    }
    const seen = new Set();
    for (const q of tp) {
      const p = { x: Math.round(q.u), z: Math.round(q.v) };
      const k = `${p.x},${p.z}`;
      if (seen.has(k)) continue;
      seen.add(k);
      cols.push({ spot: p, pieces: st.rows.map((_, l) => dress({ t: 'wall_tower', x: p.x, z: p.z, l })) });
    }
  }
  return cols;
}
// The part of a drawn wall that can go up on these plots: a column whose spot is built on already,
// or off your levelled land, is left out. { add, left (columns left out), all } or { error }.
export function fitWall(plots, w) {
  const pts = wallLine(w);
  if (pts) {
    const us = pts.map((p) => p.u), vs = pts.map((p) => p.v);
    if (Math.max(Math.max(...us) - Math.min(...us), Math.max(...vs) - Math.min(...vs)) > WALL_REACH * (w.kind === 'free' ? 1 : 2)) return { error: `That wall is too big: at most ${WALL_REACH * CELL} m ${w.kind === 'free' ? 'across' : 'from its middle'}.` };
  }
  const cols = shapedWall(w);
  if (!cols.length) return { error: w?.kind === 'free' ? 'Draw the wall on your land: press and drag along where it goes.' : 'Draw the wall on your land: choose a shape, then press and pull.' };
  const level = new Set(plots.filter((p) => p.flat != null).map((p) => `${p.ix},${p.iz}`));
  const ground = (ix, iz) => level.has(`${ix},${iz}`);
  const taken = new Set(plots.flatMap((p) => p.pieces || []).map(pieceKey));
  const ok = cols.filter((c) => c.pieces.every((p) => !taken.has(pieceKey(p)) && homePlot(p, ground)));
  const add = ok.flatMap((c) => c.pieces);
  if (add.length > MAX_WALL) return { error: `That wall is too big: up to ${MAX_WALL} pieces at once. Draw it smaller, or in parts.` };
  return { add, left: cols.length - ok.length, all: cols.flatMap((c) => c.pieces) };
}
// What a drawn wall costs: 'hire' a builder for the fair price, or 'self' (a Builder's 0.7×, anyone else READY_MARKUP×)
export function wallCost(pieces, cls, how, known) {
  const base = piecesPrice(pieces);
  if (how === 'hire') return known ? hirePrice(base, unknownFor(pieces, known)) : base;
  return Math.round(base * (cls === 'builder' ? 0.7 : READY_MARKUP));
}

// Work out a build on your plots ([{ix, iz, flat, pieces}]): `body` is { add: [pieces], remove: [keys] }
// or { building: { type, x, z, r, how: 'self' | 'hire' } }. `known` is the discoveries the builder
// has made (a hired builder only builds what you could explain to them). Returns
// { cost, byPlot: Map("ix,iz" -> pieces) } for every plot that changes, or { error }.
export function applyBuild(plots, body, cls, now, known) {
  const mine = new Map(plots.map((p) => [`${p.ix},${p.iz}`, p]));
  const ground = (ix, iz) => mine.get(`${ix},${iz}`)?.flat != null;
  const current = plots.flatMap((p) => p.pieces || []);
  let add, cost, hired = false;
  const b = body?.building, w = body?.wall;
  if (w) {
    if (!isRuler(plots)) return { error: `Only a nation's founder can raise walls in a shape (own at least ${COUNTRY_PLOTS} plots, all joined up, or an island of your own).` };
    if (w.m !== undefined && !WALL_STYLES[w.style]?.mats.includes(w.m)) return { error: 'That wall can\'t be built of that.' };
    const fit = fitWall(plots, w);
    if (fit.error) return fit;
    if (!fit.add.length) return { error: 'None of that wall is on your own levelled, empty land.' };
    const how = w.how === 'hire' ? 'hire' : 'self';
    add = fit.add.map((p) => ({ ...p }));
    if (how === 'hire') { const u = now + minutesFor(add.length) * 60000; for (const p of add) p.u = u; }
    cost = wallCost(add, cls, how, known);
    hired = how === 'hire';
  } else if (b) {
    if (!BUILDINGS[b.type]) return { error: 'Choose a building.' };
    if (!Number.isInteger(b.x) || !Number.isInteger(b.z) || ![0, 1, 2, 3].includes(b.r)) return { error: 'Choose where it goes.' };
    if (BUILDINGS[b.type].ruler && !isRuler(plots)) return { error: `Only a nation's founder can build a ${BUILDINGS[b.type].name.toLowerCase()} (own at least ${COUNTRY_PLOTS} plots, all joined up, or an island of your own).` };
    if (b.s !== undefined && sizeOrDef(b.type, b.s) !== b.s) return { error: 'Choose a size.' };
    if (b.m !== undefined && matOrDef(b.type, b.m) !== b.m) return { error: `A ${BUILDINGS[b.type].name.toLowerCase()} can't be built of that.` };
    const how = b.how === 'hire' ? 'hire' : 'self';
    add = placeBuilding(b.type, b.x, b.z, b.r, b.s, b.m);
    if (how === 'hire') { const u = now + hireMinutes(b.type, b.s) * 60000; for (const p of add) p.u = u; }
    cost = buildingCost(b.type, cls, how, b.s, b.m, known);
    hired = how === 'hire';
  } else {
    add = Array.isArray(body?.add) ? body.add : [];
    if (add.length > 500) return { error: 'Too many pieces at once.' };
    if (add.some((p) => !validPiece(p))) return { error: 'Something in the plan is not a real piece.' };
    if (add.some((p) => PIECES[p.t].chest)) return { error: 'Chests are bought in a shop and set down from your Bag.' };
    add = add.map((p) => cleanPiece({ ...p, u: undefined }));
    cost = piecesCost(add, cls);
  }
  // a hired builder brings the know-how (and was paid the master's fee above); anything you raise yourself you must know
  const lacks = hired ? [] : unknownFor(add, known);
  if (lacks.length) return { error: `You have not discovered ${DISCOVERIES[lacks[0]].name} yet. Work it out on the Discoveries page of the Builder View${b || w ? ', or hire a builder who knows it' : ''}.`, lacks };
  const remove = new Set(Array.isArray(body?.remove) ? body.remove.map(String) : []);
  if (current.some((p) => p.show && remove.has(pieceKey(p)))) return { error: 'Take the piece off the display stand before you take the stand down.' };
  if (current.some((p) => PIECES[p.t].chest && remove.has(pieceKey(p)))) return { error: 'Empty your chest and pick it up (open it beside it) before you take it away.' };
  const kept = current.filter((p) => !remove.has(pieceKey(p)));
  cost += removeCost(current.filter((p) => remove.has(pieceKey(p))), cls);
  const taken = new Set(kept.map(pieceKey));
  for (const p of add) {
    if (taken.has(pieceKey(p))) return { error: b ? 'Something is already built there. Clear the space first.' : 'Something is already built in that spot.' };
    taken.add(pieceKey(p));
  }
  const next = [...kept, ...add];
  const most = isRuler(plots) ? RULER_PIECES : MAX_PIECES;
  if (next.length > most) return { error: `That's more than ${most} pieces.` };
  if (next.filter((p) => p.t === 'spawn').length > MAX_SPAWNS) return { error: 'You can have only one Spawn Beacon. Take the old one down first.' };
  // nothing goes up over ground that is dug out (data/dig.mjs): it would hang in the air
  const dug = new Set(plots.flatMap((p) => Object.keys(p.dig || {})));
  if (dug.size && add.some((p) => !p.l && [[0, 0], [1, 0], [0, 1], [1, 1]].some(([dx, dz]) => (p.e !== 'w' || !dx) && (p.e !== 'n' || !dz) && (PIECES[p.t].on !== 'corner' || (!dx && !dz)) && dug.has(`${p.x + dx},${p.z + dz}`)))) return { error: 'That ground is dug out. Fill it in first (Dig, depth 0), or build beside it.' };
  const homes = new Map();
  for (const p of add) {
    const h = homePlot(p, ground);
    if (!h) return { error: b ? 'It has to fit on your own cleared and levelled land.' : 'Build only on your own land, once it is cleared and levelled (Land window).' };
    homes.set(p, h);
  }
  if (clashes(next).length) return { error: 'A floor can\'t go where a roof already is.' };
  const fall = unsupported(next, ground);
  if (fall.length) return { error: `${fall.length} piece${fall.length === 1 ? ' has' : 's have'} nothing holding ${fall.length === 1 ? 'it' : 'them'} up. Every piece must connect down to a foundation.`, falls: fall.map(pieceKey) };
  // regroup by plot, only for plots that changed
  const byPlot = new Map();
  const touched = new Set();
  for (const p of current) if (remove.has(pieceKey(p))) touched.add(homeKey(p, ground));
  for (const [, h] of homes) touched.add(`${h.ix},${h.iz}`);
  for (const k of touched) byPlot.set(k, []);
  for (const p of kept) { const k = homeKey(p, ground); if (byPlot.has(k)) byPlot.get(k).push(p); }
  for (const [p, h] of homes) byPlot.get(`${h.ix},${h.iz}`).push(p);
  return { cost, byPlot };
}

// Put a piece of gear on one of your display stands ({ x, z, l }), or take it off (item null).
// Changes the stand in `plots` and returns { plot, old } (old: what was on it), or { error }.
export function setStand(plots, at, item, now = Date.now()) {
  if (item && isArtifact(item.id)) return { error: ARTIFACT_NO };
  for (const p of plots) {
    for (const q of p.pieces || []) {
      if (q.t !== 'stand' || q.x !== at?.x || q.z !== at?.z || q.l !== at?.l) continue;
      if (q.u && q.u > now) return { error: 'The stand is not finished yet.' };
      if (item && q.show) return { error: 'Something is already on this stand. Take it off first.' };
      if (!item && !q.show) return { error: 'The stand is empty.' };
      const old = q.show || null;
      if (item) q.show = item; else delete q.show;
      return { plot: p, old };
    }
  }
  return { error: 'There is no display stand of yours there.' };
}
// Set a chest down at { t: chest id, x, z, l } on one of your plots: it stands on a finished floor or
// foundation, in a spot of its own. Changes the plot in `plots` and returns { plot, piece }, or { error }.
// `c` is the chest's number (where its things are kept).
export function placeChest(plots, at, c, now = Date.now()) {
  const p = { t: at?.t, x: at?.x, z: at?.z, l: at?.l, c };
  if (!isChest(p.t) || !validPiece(p)) return { error: 'Choose a chest to set down.' };
  const mine = new Map(plots.map((q) => [`${q.ix},${q.iz}`, q]));
  const ground = (ix, iz) => mine.get(`${ix},${iz}`)?.flat != null;
  const home = homePlot(p, ground);
  if (!home) return { error: 'Set a chest down on your own land (bought or rented), once it is cleared and levelled.' };
  const all = plots.flatMap((q) => q.pieces || []);
  if (all.filter((q) => PIECES[q.t]?.chest).length >= MAX_CHESTS) return { error: `You have ${MAX_CHESTS} chests already: pick one up first.` };
  const floor = all.find((q) => (q.t === 'foundation' || q.t === 'floor') && q.x === p.x && q.z === p.z && q.l === p.l);
  if (!floor) return { error: 'A chest must stand on a floor or foundation you have built.' };
  if (floor.u && floor.u > now) return { error: 'That floor is not finished yet.' };
  if (all.some((q) => pieceKey(q) === pieceKey(p))) return { error: 'Something already stands there. Move to an empty spot.' };
  if (unsupported([...all, p], ground).some((q) => q === p)) return { error: 'A chest must stand on a floor or foundation you have built.' };
  const plot = mine.get(`${home.ix},${home.iz}`);
  const piece = cleanPiece(p);
  plot.pieces = [...(plot.pieces || []), piece];
  return { plot, piece };
}
// Pick up the chest at { x, z, l } (the caller checks it is empty). Returns { plot, piece } or { error }.
export function liftChest(plots, at) {
  for (const plot of plots) {
    const i = (plot.pieces || []).findIndex((q) => PIECES[q.t]?.chest && q.x === at?.x && q.z === at?.z && q.l === at?.l);
    if (i < 0) continue;
    const piece = plot.pieces[i];
    plot.pieces = plot.pieces.filter((_, j) => j !== i);
    return { plot, piece };
  }
  return { error: 'There is no chest of yours there.' };
}
// the chests standing on these plots
export const chestsOn = (plots) => plots.flatMap((p) => (p.pieces || []).filter((q) => CHEST_IDS.includes(q.t)));
const homeKey = (p, ok) => { const h = homePlot(p, ok); return h ? `${h.ix},${h.iz}` : ''; };
