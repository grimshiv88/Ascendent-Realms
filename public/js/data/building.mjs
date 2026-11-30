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
  spawn: { name: 'Spawn Shrine', on: 'cell', price: 800, text: 'When you fall, you wake up here instead of back home. One per player. Stands on a foundation or floor.' },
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
export const unknownFor = (pieces, known) => [...new Set(pieces.map((p) => PIECES[p.t].know).filter((k) => k && !known.includes(k)))];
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
  return true;
}
// keep only the fields that matter
export const cleanPiece = (p) => {
  const q = { t: p.t, x: p.x, z: p.z, l: p.l };
  if (PIECES[p.t].on === 'edge') q.e = p.e;
  if (p.t === 'stairs' || p.t === 'roof') q.r = p.r || 0;
  if (p.u) q.u = p.u;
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
// three narrow houses side by side, sharing their walls, each with its own door and stairs
function rowHouses() {
  const seen = new Map();
  for (let i = 0; i < 3; i++) for (const p of box(3, 4, 2, { doors: [[1, 4]], stairsAt: [0, 0] })) seen.set(pieceKey({ ...p, x: p.x + i * 3 }), { ...p, x: p.x + i * 3 });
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
export const BUILDINGS = {
  hut: { name: 'Hut', size: [2, 2], pieces: () => box(2, 2, 1, { windows: false }), text: 'One small room. A start.' },
  cottage: { name: 'Cottage', size: [3, 3], pieces: () => box(3, 3, 1), text: 'A snug home with windows.' },
  house: { name: 'House', size: [3, 4], pieces: () => box(3, 4, 2), text: 'Two storeys, with stairs.' },
  shop: { name: 'Shop', size: [4, 3], pieces: () => box(4, 3, 1, { doors: [[1, 3], [2, 3]] }), text: 'A wide front with two doors.' },
  smithy: { name: 'Smithy', size: [3, 3], pieces: () => [...box(3, 3, 1, { doors: [[0, 3], [1, 3], [2, 3]], windows: false }), { t: 'anvil', x: 1, z: 1, l: 0 }, { t: 'stand', x: 0, z: 2, l: 0 }, { t: 'stand', x: 2, z: 2, l: 0 }], text: 'Open to the street, with an anvil and forge inside, and two display stands at the front to show off your work.' },
  barn: { name: 'Barn', size: [4, 5], pieces: () => box(4, 5, 2, { doors: [[1, 5], [2, 5]], windows: false }), text: 'Tall and wide, for animals and crops.' },
  tower: { name: 'Watchtower', size: [2, 2], pieces: () => box(2, 2, 4), text: 'Four storeys to see far across your land.' },
  manor: { name: 'Manor', size: [5, 5], pieces: () => box(5, 5, 3, { doors: [[2, 5]] }), text: 'Three grand storeys.' },
  shrine: { name: 'Spawn Shrine', size: [1, 1], pieces: () => [{ t: 'foundation', x: 0, z: 0, l: 0 }, { t: 'spawn', x: 0, z: 0, l: 0 }], text: 'Wake up here when you fall, instead of back home. Only one.' },
  // a nation's castle and its city
  castle: { name: 'Castle', size: [10, 10], ruler: true, pieces: () => castle(), text: 'Walls, towers and a keep. Only for a nation\'s founder.' },
  great_castle: { name: 'Great castle', size: [16, 16], ruler: true, pieces: () => castle({ W: 16, wallH: 4, towerW: 3, towerH: 7, keepW: 6, keepH: 6 }), text: '64 m across: four-storey walls, seven-storey corner towers and a six-storey keep. Only for a nation\'s founder.' },
  town_hall: { name: 'Town hall', size: [6, 5], ruler: true, pieces: () => box(6, 5, 3, { doors: [[2, 5], [3, 5]] }), text: 'Where your city is run. Three storeys over the main square. Only for a nation\'s founder.' },
  market_hall: { name: 'Market hall', size: [6, 4], pieces: () => box(6, 4, 1, { doors: [0, 1, 2, 3, 4, 5].map((x) => [x, 4]), windows: false }), text: 'A long hall open to the street all along its front, for stalls.' },
  inn: { name: 'Inn', size: [5, 4], pieces: () => box(5, 4, 3, { doors: [[2, 4]] }), text: 'Three storeys: a hall for food and drink below, rooms to rent above.' },
  row_houses: { name: 'Row of houses', size: [9, 4], pieces: rowHouses, text: 'Three two-storey houses side by side, each with its own door. Quick streets for a new city.' },
  // walls and defences
  fence_run: { name: 'Fence', size: [5, 1], pieces: () => wallRun(5, ['fence']), text: 'A 20 m wooden fence.' },
  railings: { name: 'Iron railings', size: [5, 1], pieces: () => wallRun(5, ['iron_fence']), text: '20 m of tall black railings.' },
  palisade_run: { name: 'Palisade', size: [5, 1], pieces: () => wallRun(5, ['palisade']), text: '20 m of sharpened stakes.' },
  fortress_wall: { name: 'Fortress wall', size: [5, 1], pieces: () => wallRun(5, ['stone_wall', 'stone_wall', 'battlement'], { turrets: true }), text: '20 m of stone wall, two storeys high, with battlements and a turret at each end.' },
  castle_wall: { name: 'Castle wall', size: [5, 1], pieces: () => wallRun(5, ['stone_wall', 'slit_wall', 'stone_wall', 'battlement'], { turrets: true }), text: '20 m of great wall, three storeys high, with arrow slits, battlements and turrets.' },
  gatehouse: { name: 'Gatehouse', size: [3, 1], pieces: () => wallRun(3, ['stone_wall', 'slit_wall', 'battlement'], { turrets: true, middle: 'gate' }), text: 'A great gate in a stone wall, between two turrets.' },
  turret: { name: 'Turret', size: [1, 1], pieces: () => [0, 1, 2, 3].map((l) => ({ t: 'wall_tower', x: 0, z: 0, l })), text: 'A lone stone turret, four storeys tall. Put one where two walls meet.' },
  fort: { name: 'Wooden fort', size: [6, 6], pieces: () => [...ring(6, 'palisade', 'gate'), ...box(2, 2, 3).map((p) => ({ ...p, x: p.x + 1, z: p.z + 1 }))], text: 'A ring of stakes with a gate, and a watchtower inside.' },
  stone_keep: { name: 'Stone fort', size: [8, 8], pieces: () => [...ring(8, 'stone_wall', 'gate'), ...ring(8, 'stone_wall', 'stone_wall').map((p) => ({ ...p, l: 1 })), ...ring(8, 'battlement', 'battlement').map((p) => ({ ...p, l: 2 })),
    ...[[0, 0], [8, 0], [0, 8], [8, 8]].flatMap(([x, z]) => [0, 1, 2, 3].map((l) => ({ t: 'wall_tower', x, z, l })))], text: 'Two-storey stone walls with battlements, a gate and four turrets. Build your own keep inside.' },
};
// The ready buildings in sections, as the Builder shows them
export const BUILDING_GROUPS = [
  ['Homes', ['hut', 'cottage', 'house', 'manor']],
  ['Work', ['shop', 'smithy', 'barn']],
  ['Walls and fences', ['fence_run', 'railings', 'palisade_run', 'fortress_wall', 'castle_wall', 'gatehouse']],
  ['Towers and forts', ['tower', 'turret', 'fort', 'stone_keep']],
  ['Castle and city', ['castle', 'great_castle', 'town_hall', 'market_hall', 'inn', 'row_houses']],
  ['Special', ['shrine']],
];

// The discoveries a ready-made building needs: those of every piece in it
const needsOf = new Map();
export function buildingNeeds(type) {
  if (!needsOf.has(type)) needsOf.set(type, unknownFor(BUILDINGS[type].pieces(), []));
  return needsOf.get(type);
}

// A ready-made building's pieces placed with its north-west corner on cell (x, z), turned `r` quarter turns
export function placeBuilding(type, x, z, r = 0) {
  const b = BUILDINGS[type];
  const [w, d] = b.size;
  return b.pieces().map((p) => {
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
    return q;
  });
}
export const buildingSize = (type, r = 0) => { const [w, d] = BUILDINGS[type].size; return r % 2 ? [d, w] : [w, d]; };

const piecesPrice = (pieces) => pieces.reduce((a, p) => a + PIECES[p.t].price, 0);
// Building piece by piece in the Builder View
export const piecesCost = (pieces, cls) => Math.round(piecesPrice(pieces) * (cls === 'builder' ? BUILDER_SHARE : 1));
// Taking pieces down costs too: about a third of what they cost to build (at least 1 Copper each)
export const REMOVE_SHARE = 0.3;
export const removeCost = (pieces, cls) => pieces.length ? Math.max(pieces.length, Math.round(piecesCost(pieces, cls) * REMOVE_SHARE)) : 0;

// A ready-made building costs very different amounts depending on who puts it up:
//  - 'hire': post a quest for a builder; they take a while, but it's the fair price
//  - 'self': raise it at once from the Builder View. A Builder does this cheaper than hiring;
//    anyone else pays a fortune for it
export const READY_MARKUP = 6;
export function buildingCost(type, cls, how) {
  const base = piecesPrice(BUILDINGS[type].pieces());
  if (how === 'hire') return base;
  return Math.round(base * (cls === 'builder' ? 0.7 : READY_MARKUP));
}
// how long a hired builder takes: a minute for every 12 pieces, at least 2
export const minutesFor = (n) => Math.max(2, Math.ceil(n / 12));
export const hireMinutes = (type) => minutesFor(BUILDINGS[type].pieces().length);

// ---------- walls drawn in a shape ----------
// A nation's founder picks a shape, presses and pulls it out to the size they want, and a whole wall
// goes up along it: every storey, battlements on top, a turret at each point and a great gate in the
// south. It is priced like a ready building, so the bigger it is drawn, the more it costs.
export const WALL_STYLES = {
  palisade: { name: 'Palisade', rows: ['palisade'], towers: false, text: 'Sharpened stakes. Cheap and quick.' },
  fortress: { name: 'Fortress wall', rows: ['stone_wall', 'stone_wall', 'battlement'], towers: true, text: 'Two storeys of stone with battlements and turrets.' },
  castle: { name: 'Castle wall', rows: ['stone_wall', 'slit_wall', 'stone_wall', 'battlement'], towers: true, text: 'Three storeys with arrow slits, battlements and turrets.' },
};
export const WALL_SHAPES = ['square', 'circle', 'triangle', 'pentagon', 'hexagon', 'octagon', 'star'];
export const MAX_WALL = 2400; // pieces in one drawn wall
export const WALL_REACH = 300; // cells from where you press to where you let go (1.2 km)
const okPoint = (p) => p && Number.isFinite(p.u) && Number.isFinite(p.v) && Math.abs(p.u) < 1e6 && Math.abs(p.v) < 1e6;
// How big a drawn wall is: metres round it and the ground it closes in (m²)
export function wallSize(kind, a, b) {
  const pts = outline(kind, a, b);
  let round = 0, area = 0;
  for (let i = 1; i < pts.length; i++) {
    round += Math.hypot(pts[i].u - pts[i - 1].u, pts[i].v - pts[i - 1].v);
    area += pts[i - 1].u * pts[i].v - pts[i].u * pts[i - 1].v;
  }
  return { round: Math.round(round * CELL), area: Math.round(Math.abs(area / 2) * CELL * CELL) };
}
// Every piece of a wall drawn as `kind` from a to b, a column at a time: { spot, pieces }
export function shapedWall(kind, a, b, style) {
  const st = WALL_STYLES[style];
  if (!st || !WALL_SHAPES.includes(kind) || !okPoint(a) || !okPoint(b)) return [];
  const edges = shapeSpots(kind, a, b, 'edge');
  // the gate: the middle of the southernmost run of wall
  const south = edges.filter((s) => s.e === 'n');
  const zMax = Math.max(...south.map((s) => s.z));
  const row = south.filter((s) => s.z === zMax).sort((p, q) => p.x - q.x);
  const gate = row[Math.floor(row.length / 2)];
  const cols = edges.map((s) => ({ spot: s, pieces: st.rows.map((t, l) => ({ t: l === 0 && s === gate ? 'gate' : t, x: s.x, z: s.z, l, e: s.e })) }));
  if (st.towers) {
    // turrets at the shape's points; round a circle, one every eight cells or so
    let pts = outline(kind, a, b).slice(0, -1).map((p) => ({ x: Math.round(p.u), z: Math.round(p.v) }));
    if (kind === 'circle') { const every = Math.max(1, Math.round(pts.length / Math.max(4, Math.round(edges.length / 8)))); pts = pts.filter((_, i) => i % every === 0); }
    const seen = new Set();
    for (const p of pts) {
      const k = `${p.x},${p.z}`;
      if (seen.has(k)) continue;
      seen.add(k);
      cols.push({ spot: p, pieces: st.rows.map((_, l) => ({ t: 'wall_tower', x: p.x, z: p.z, l })) });
    }
  }
  return cols;
}
// The part of a drawn wall that can go up on these plots: a column whose spot is built on already,
// or off your levelled land, is left out. { add, left (columns left out), all } or { error }.
export function fitWall(plots, w) {
  if (okPoint(w?.a) && okPoint(w?.b) && Math.hypot(w.b.u - w.a.u, w.b.v - w.a.v) > WALL_REACH) return { error: `That wall is too big: pull it out at most ${WALL_REACH * CELL} m.` };
  const cols = shapedWall(w?.kind, w?.a, w?.b, w?.style);
  if (!cols.length) return { error: 'Draw the wall on your land: choose a shape, then press and pull.' };
  const level = new Set(plots.filter((p) => p.flat != null).map((p) => `${p.ix},${p.iz}`));
  const ground = (ix, iz) => level.has(`${ix},${iz}`);
  const taken = new Set(plots.flatMap((p) => p.pieces || []).map(pieceKey));
  const ok = cols.filter((c) => c.pieces.every((p) => !taken.has(pieceKey(p)) && homePlot(p, ground)));
  const add = ok.flatMap((c) => c.pieces);
  if (add.length > MAX_WALL) return { error: `That wall is too big: up to ${MAX_WALL} pieces at once. Draw it smaller, or in parts.` };
  return { add, left: cols.length - ok.length, all: cols.flatMap((c) => c.pieces) };
}
// What a drawn wall costs: 'hire' a builder for the fair price, or 'self' (a Builder's 0.7×, anyone else READY_MARKUP×)
export function wallCost(pieces, cls, how) {
  const base = piecesPrice(pieces);
  return how === 'hire' ? base : Math.round(base * (cls === 'builder' ? 0.7 : READY_MARKUP));
}

// Work out a build on your plots ([{ix, iz, flat, pieces}]): `body` is { add: [pieces], remove: [keys] }
// or { building: { type, x, z, r, how: 'self' | 'hire' } }. `known` is the discoveries the builder
// has made (a hired builder only builds what you could explain to them). Returns
// { cost, byPlot: Map("ix,iz" -> pieces) } for every plot that changes, or { error }.
export function applyBuild(plots, body, cls, now, known) {
  const mine = new Map(plots.map((p) => [`${p.ix},${p.iz}`, p]));
  const ground = (ix, iz) => mine.get(`${ix},${iz}`)?.flat != null;
  const current = plots.flatMap((p) => p.pieces || []);
  let add, cost;
  const b = body?.building, w = body?.wall;
  if (w) {
    if (!isRuler(plots)) return { error: `Only a nation's founder can raise walls in a shape (own at least ${COUNTRY_PLOTS} plots, all joined up, or an island of your own).` };
    const fit = fitWall(plots, w);
    if (fit.error) return fit;
    if (!fit.add.length) return { error: 'None of that wall is on your own levelled, empty land.' };
    const how = w.how === 'hire' ? 'hire' : 'self';
    add = fit.add.map((p) => ({ ...p }));
    if (how === 'hire') { const u = now + minutesFor(add.length) * 60000; for (const p of add) p.u = u; }
    cost = wallCost(add, cls, how);
  } else if (b) {
    if (!BUILDINGS[b.type]) return { error: 'Choose a building.' };
    if (!Number.isInteger(b.x) || !Number.isInteger(b.z) || ![0, 1, 2, 3].includes(b.r)) return { error: 'Choose where it goes.' };
    if (BUILDINGS[b.type].ruler && !isRuler(plots)) return { error: `Only a nation's founder can build a ${BUILDINGS[b.type].name.toLowerCase()} (own at least ${COUNTRY_PLOTS} plots, all joined up, or an island of your own).` };
    const how = b.how === 'hire' ? 'hire' : 'self';
    add = placeBuilding(b.type, b.x, b.z, b.r);
    if (how === 'hire') { const u = now + hireMinutes(b.type) * 60000; for (const p of add) p.u = u; }
    cost = buildingCost(b.type, cls, how);
  } else {
    add = Array.isArray(body?.add) ? body.add : [];
    if (add.length > 500) return { error: 'Too many pieces at once.' };
    if (add.some((p) => !validPiece(p))) return { error: 'Something in the plan is not a real piece.' };
    if (add.some((p) => PIECES[p.t].chest)) return { error: 'Chests are bought in a shop and set down from your Bag.' };
    add = add.map((p) => cleanPiece({ ...p, u: undefined }));
    cost = piecesCost(add, cls);
  }
  const lacks = unknownFor(add, known);
  if (lacks.length) return { error: `You have not discovered ${DISCOVERIES[lacks[0]].name} yet. Work it out on the Discoveries page of the Builder View.`, lacks };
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
  if (next.filter((p) => p.t === 'spawn').length > MAX_SPAWNS) return { error: 'You can have only one Spawn Shrine. Take the old one down first.' };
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
