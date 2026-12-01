// The insides of the houses in the great cities: the rooms, the stairs and where every piece of
// furniture stands. A house is built for whoever lives in it: its rooms, doorways, beds, chairs and
// tables grow or shrink with that race's height (a Giant's chair is twice a Hobbit's), so every race
// fits its own home. There are three kinds of home, by the quarter the house stands in:
//   dump    a one-room shack: a straw bed, a crate table, a cell shelf and a few crates
//   common  a town house on two floors: hall and stairs, living room, dining and charging room;
//           upstairs a main bedroom, a second bedroom and a study
//   noble   a manor: a hall two storeys high with a grand stair and galleries round it, a sitting
//           room, a library, a dining room and a charging room; upstairs the main bedroom, a
//           dressing room, a second bedroom and a guest room
// (No washrooms or toilets: Mohammed, 2026-12-01. Nobody here needs them: everyone is a Construct.)
// Everything here is in metres, in the house's own frame: x across (the front door at x = doorX),
// z in from the front wall (z = 0) to the back wall (z = D), y up (a piece's own `y`, for things
// hung on a wall or from the ceiling, is from its floor). A piece's `rot` is the way its
// front faces (0: towards +z, the front door's side of a back wall piece faces -z = Math.PI).
// Built in world/homeinterior.js; the pieces themselves are drawn in world/furniture.js.
import { bodyHeight } from './bodies.mjs';
import { seeded } from './birth.mjs';

const PI = Math.PI, H = PI / 2;
// How big a home is made for someone of this race: 1 is a body of 1.8 m. The smallest (a fairy, a
// goblin) are not made tinier than about two-thirds, or the camera would have no room at all.
export const homeScale = (race, form = 'humanoid') => Math.max(0.62, Math.min(2.25, bodyHeight(race, form) / 1.8));
export const sizeClass = (s) => (s < 0.8 ? 'small' : s > 1.5 ? 'large' : 'medium');
export const SIZE_NAMES = { small: 'Small', medium: 'Medium', large: 'Large' };

// Each kind of piece: [width (x), depth (z), height, solid]. Height 0 marks something on the floor
// (a rug); `wall` pieces hang on a wall at `y` and stand on nothing.
export const PIECES = {
  pallet: [0.9, 1.9, 0.35, true], bed_single: [1.0, 2.1, 1.0, true], bed_double: [1.7, 2.2, 1.1, true], bed_four: [1.9, 2.3, 2.4, true],
  nightstand: [0.5, 0.45, 0.6, true], wardrobe: [1.3, 0.6, 2.1, true], dresser: [1.2, 0.5, 1.6, true], chest: [1.0, 0.5, 0.55, true],
  chest_small: [0.8, 0.45, 0.5, true], bookcase: [1.0, 0.38, 2.0, true], desk: [1.3, 0.65, 0.78, true], desk_grand: [1.6, 0.75, 0.8, true],
  chair: [0.48, 0.46, 0.95, true], armchair: [0.85, 0.85, 1.05, true], sofa: [2.0, 0.9, 0.95, true], sofa_grand: [2.2, 0.95, 1.0, true],
  stool: [0.4, 0.4, 0.5, true], bench: [1.4, 0.4, 0.48, true], table_round: [1.2, 1.2, 0.75, true], table_square: [1.0, 1.0, 0.75, true],
  table_crate: [0.8, 0.8, 0.7, true], table_long: [2.2, 0.95, 0.76, true], table_banquet: [3.2, 1.1, 0.76, true], table_low: [1.1, 0.6, 0.45, true],
  sideboard: [1.8, 0.5, 0.95, true], sideboard_grand: [2.0, 0.55, 1.0, true], console: [1.2, 0.4, 0.85, true], cabinet_glass: [1.4, 0.5, 2.0, true],
  fireplace: [1.8, 0.6, 1.4, true], fireplace_grand: [2.2, 0.7, 1.6, true], cell_rack: [1.2, 0.45, 1.8, true], cell_shelf: [1.2, 0.45, 1.4, true],
  cell_cabinet: [1.0, 0.5, 0.95, true], workbench: [1.6, 0.7, 0.92, true], coat_rack: [0.5, 0.5, 1.8, true], lamp_stand: [0.4, 0.4, 1.6, true],
  plant: [0.6, 0.6, 1.3, true], mirror_stand: [0.6, 0.4, 1.7, true], screen: [1.6, 0.3, 1.7, true], globe: [0.6, 0.6, 1.1, true],
  crate: [0.6, 0.6, 0.6, true],
  rug: [2, 2, 0, false], rug_round: [2, 2, 0, false], runner: [1, 3, 0, false],
  shelf: [1.2, 0.3, 0.3, false, 'wall'], wall_map: [1.4, 0.05, 0.9, false, 'wall'], tapestry: [1.6, 0.05, 2.2, false, 'wall'], lamp_wall: [0.3, 0.3, 0.4, false, 'wall'],
  lamp_hang: [0.5, 0.5, 0.6, false, 'ceiling'], chandelier: [1.6, 1.6, 1.2, false, 'ceiling'],
};
// what each kind is called (the room's own list, and Part 2's shop)
export const PIECE_NAMES = {
  pallet: 'Straw pallet', bed_single: 'Single bed', bed_double: 'Double bed', bed_four: 'Four-poster bed', nightstand: 'Bedside table', wardrobe: 'Wardrobe',
  dresser: 'Dresser with mirror', chest: 'Chest', chest_small: 'Small chest', bookcase: 'Bookcase', desk: 'Desk', desk_grand: 'Writing desk', chair: 'Chair',
  armchair: 'Armchair', sofa: 'Sofa', sofa_grand: 'Grand sofa', stool: 'Stool', bench: 'Bench', table_round: 'Round table', table_square: 'Square table',
  table_crate: 'Crate table', table_long: 'Dining table', table_banquet: 'Banquet table', table_low: 'Low table', sideboard: 'Sideboard', sideboard_grand: 'Grand sideboard',
  console: 'Console table', cabinet_glass: 'Glass cabinet', fireplace: 'Fireplace', fireplace_grand: 'Grand fireplace', cell_rack: 'Charging rack', cell_shelf: 'Cell shelf',
  cell_cabinet: 'Cell cabinet', workbench: 'Workbench', coat_rack: 'Coat stand',
  lamp_stand: 'Standing lamp', plant: 'Potted plant', mirror_stand: 'Standing mirror', screen: 'Folding screen', globe: 'Globe', crate: 'Crate', rug: 'Rug',
  rug_round: 'Round rug', runner: 'Runner', shelf: 'Wall shelf', wall_map: 'Wall map', tapestry: 'Pattern hanging', lamp_wall: 'Wall lamp', lamp_hang: 'Hanging lamp',
  chandelier: 'Chandelier',
};
// the beds, and where on each you lie (its middle)
export const BEDS = new Set(['pallet', 'bed_single', 'bed_double', 'bed_four']);
// what you can sit on, and the seat's height (for a 1.8 m body)
export const SEATS = { chair: 0.48, armchair: 0.45, sofa: 0.45, sofa_grand: 0.46, stool: 0.5, bench: 0.48 };

// Wood, cloth and wall colours a house is done out in (chosen by the house, always the same)
export const WOODS = [
  { name: 'oak', wood: '#8a6440', dark: '#5a3e26' }, { name: 'walnut', wood: '#5e3c24', dark: '#3a2416' },
  { name: 'pine', wood: '#b48c5c', dark: '#7a5a36' }, { name: 'cherry', wood: '#7e3e2a', dark: '#4e2418' },
  { name: 'ash', wood: '#c2a67e', dark: '#8a7050' }, { name: 'ebony', wood: '#3a2c26', dark: '#1e1612' },
];
export const CLOTHS = ['#8a2a2a', '#2a3e6e', '#2e5a3a', '#b08a2a', '#5e2e5e', '#2a6a6a', '#d8cbb0', '#4a4e5a', '#a0522d'];
export const PLASTERS = { dump: ['#8a7e6a', '#7a705e', '#6e6656'], common: ['#e4d8c0', '#d8ccb0', '#e8e0cc', '#d0c4a8', '#c8d0c0'], noble: ['#efe8da', '#e6dcc8', '#dfe2e6', '#eadfd0'] };
export const FLOORS = { dump: ['boards'], common: ['boards', 'boards', 'tiles'], noble: ['parquet', 'marble', 'parquet'] };

// ---------- the three plans (for a 1.8 m body; scaled by homePlan) ----------
const it = (kind, x, z, rot = 0, extra = {}) => ({ kind, x, z, rot, ...extra });
const room = (id, name, x0, x1, z0, z1) => ({ id, name, x0, x1, z0, z1 });
// a wall along x (z fixed) or along z (x fixed), with doorways [from, to] measured along it from its start
const wallX = (z, x0, x1, gaps = []) => ({ x0, z0: z, x1, z1: z, gaps });
const wallZ = (x, z0, z1, gaps = []) => ({ x0: x, z0, x1: x, z1, gaps });

function dumpPlan(R) {
  const W = 6, D = 5;
  return {
    W, D, door: { x: -1.6, w: 1.0, h: 2.05 }, up: 0,
    levels: [{
      y: 0, ceil: 2.7, floor: [[-W / 2, W / 2, 0, D]],
      rooms: [room('main', 'Shack', -W / 2, W / 2, 0, D)],
      walls: [],
      items: [
        it('pallet', 2.3, 4.0, PI, { bed: 'owner', room: 'main' }),
        it('chest_small', 2.3, 2.75, PI, { room: 'main' }),
        it('rug', -0.4, 3.2, 0, { w: 1.7, d: 1.2, room: 'main' }),
        it('table_crate', -0.4, 3.2, 0, { room: 'main' }),
        it('stool', -1.2, 3.2, H, { room: 'main' }),
        it('stool', 0.4, 3.2, -H, { room: 'main' }),
        it('cell_shelf', -2.75, 3.8, H, { room: 'main' }),
        it('chest_small', -2.68, 1.55, H, { room: 'main' }),
        it('crate', -2.65, 0.55, 0, { room: 'main' }),
        it('crate', 2.62, 0.55, 0, { room: 'main' }),
        it(R() < 0.5 ? 'crate' : 'plant', 1.85, 0.55, 0, { room: 'main' }),
        it('shelf', 2.85, 1.7, -H, { y: 1.5, room: 'main' }),
        it('lamp_hang', 0, 2.4, 0, { room: 'main' }),
      ],
    }],
    stairs: [], rails: [],
  };
}

function commonPlan(R) {
  const W = 12, D = 10, UP = 3.2;
  const round = R() < 0.5;
  return {
    W, D, door: { x: 0, w: 1.2, h: 2.3 }, up: UP,
    levels: [
      {
        y: 0, ceil: UP - 0.2, floor: [[-W / 2, W / 2, 0, D]],
        rooms: [room('hall', 'Hall', -1.5, 1.5, 0, D), room('living', 'Living room', -W / 2, -1.5, 0, D), room('dining', 'Dining and charging room', 1.5, W / 2, 0, D)],
        walls: [wallZ(-1.5, 0, D, [[1.6, 2.8]]), wallZ(1.5, 0, D, [[1.6, 2.8]])],
        items: [
          // the hall
          it('runner', 0, 2.1, 0, { w: 1.0, d: 3.4, room: 'hall' }),
          it('coat_rack', -1.15, 0.5, 0, { room: 'hall' }),
          it('lamp_wall', -1.3, 3.6, H, { y: 2.0, room: 'hall' }),
          it('plant', -1.1, 9.55, 0, { room: 'hall' }),
          // the living room, round its fireplace
          it('fireplace', -5.7, 5, H, { room: 'living' }),
          it('rug', -4.2, 5, 0, { w: 3.4, d: 2.8, room: 'living' }),
          it('table_low', -4.4, 5, H, { room: 'living' }),
          it('sofa', -3.0, 5, -H, { room: 'living' }),
          it('armchair', -4.4, 3.2, 0, { room: 'living' }),
          it('armchair', -4.4, 6.8, PI, { room: 'living' }),
          it('bookcase', -4.6, 9.8, PI, { room: 'living' }),
          it('bookcase', -3.4, 9.8, PI, { room: 'living' }),
          it('lamp_stand', -2.1, 9.4, 0, { room: 'living' }),
          it('plant', -5.6, 9.3, 0, { room: 'living' }),
          it('plant', -5.6, 0.6, 0, { room: 'living' }),
          it('wall_map', -1.58, 7, -H, { y: 1.9, room: 'living' }),
          it('lamp_hang', -3.75, 5, 0, { room: 'living' }),
          // dining and charging room
          it('rug', 3.9, 5.2, 0, { w: 2.8, d: 4.2, room: 'dining' }),
          it('table_long', 3.9, 5.2, H, { room: 'dining' }),
          it('chair', 2.95, 4.65, H, { room: 'dining' }), it('chair', 2.95, 5.75, H, { room: 'dining' }),
          it('chair', 4.85, 4.65, -H, { room: 'dining' }), it('chair', 4.85, 5.75, -H, { room: 'dining' }),
          it('chair', 3.9, 3.55, 0, { room: 'dining' }), it('chair', 3.9, 6.85, PI, { room: 'dining' }),
          it('sideboard', 5.73, 4.6, -H, { room: 'dining' }),
          it('cell_cabinet', 2.75, 9.73, PI, { room: 'dining' }),
          it('workbench', 4.45, 9.63, PI, { room: 'dining' }),
          it('cell_rack', 5.76, 8.1, -H, { room: 'dining' }),
          it('plant', 5.6, 0.6, 0, { room: 'dining' }),
          it('shelf', 1.58, 7.6, H, { y: 1.6, room: 'dining' }),
          it('lamp_hang', 3.9, 5.2, 0, { room: 'dining' }),
        ],
      },
      {
        y: UP, ceil: 2.9,
        // (the stair comes up through the floor: there is no floor over it)
        floor: [[-W / 2, W / 2, 0, 4.3], [-W / 2, 0.05, 4.3, D], [1.45, W / 2, 4.3, D], [0.05, 1.45, 9.7, D]],
        rooms: [room('landing', 'Landing', -1.5, 1.5, 0, D), room('bed1', 'Main bedroom', -W / 2, -1.5, 0, 6), room('study', 'Study', -W / 2, -1.5, 6, D), room('bed2', 'Second bedroom', 1.5, W / 2, 0, D)],
        walls: [wallZ(-1.5, 0, D, [[1.6, 2.8], [7.4, 8.6]]), wallX(6, -W / 2, -1.5), wallZ(1.5, 0, D, [[1.6, 2.8]])],
        items: [
          // the main bedroom
          it('rug', -4.3, 3.4, 0, { w: 2.6, d: 3.2, room: 'bed1' }),
          it('bed_double', -4.9, 3.4, H, { bed: 'owner', room: 'bed1' }),
          it('nightstand', -5.75, 1.95, H, { room: 'bed1' }), it('nightstand', -5.75, 4.85, H, { room: 'bed1' }),
          it('chest', -3.5, 3.4, -H, { room: 'bed1' }),
          it('wardrobe', -3.0, 5.68, PI, { room: 'bed1' }),
          it('dresser', -4.2, 0.27, 0, { room: 'bed1' }),
          it('lamp_stand', -1.95, 5.6, 0, { room: 'bed1' }),
          it('lamp_hang', -3.75, 3, 0, { room: 'bed1' }),
          // the study
          it('rug', -4.2, 8.0, 0, { w: 2.6, d: 2.2, room: 'study' }),
          it('desk', -4.6, 9.6, PI, { room: 'study' }),
          it('chair', -4.6, 8.85, 0, { room: 'study' }),
          it('bookcase', -5.78, 7.3, H, { room: 'study' }),
          it('armchair', -3.0, 7.0, -H, { room: 'study' }),
          it('wall_map', -3.75, 6.1, 0, { y: 1.7, room: 'study' }),
          it('plant', -2.0, 9.6, 0, { room: 'study' }),
          it('lamp_hang', -3.75, 8, 0, { room: 'study' }),
          // the second bedroom (a child's, in a family's house)
          it('rug', 3.8, 5.5, 0, { w: 2.4, d: 3.0, room: 'bed2' }),
          it('bed_single', 4.6, 8.9, PI, { bed: 'child', room: 'bed2' }),
          it('nightstand', 3.75, 9.7, PI, { room: 'bed2' }),
          it('desk', 5.65, 4.5, -H, { room: 'bed2' }),
          it('chair', 4.95, 4.5, H, { room: 'bed2' }),
          it('wardrobe', 5.0, 0.32, 0, { room: 'bed2' }),
          it('bookcase', 2.4, 9.8, PI, { room: 'bed2' }),
          it(round ? 'globe' : 'chest_small', 2.1, 0.6, 0, { room: 'bed2' }),
          it('shelf', 1.58, 6, H, { y: 1.55, room: 'bed2' }),
          it('lamp_hang', 3.75, 5, 0, { room: 'bed2' }),
          // the landing
          it('plant', 1.1, 0.5, 0, { room: 'landing' }),
          it('lamp_wall', -1.3, 3.4, H, { y: 2.0, room: 'landing' }),
        ],
      },
    ],
    // the stair climbs from the back of the hall to the landing over the door
    stairs: [{ x0: 0.05, x1: 1.45, z0: 4.3, z1: 9.7, y0: UP, y1: 0 }],
    rails: [{ x0: 0.05, z0: 4.3, x1: 0.05, z1: 9.7, y: UP }, { x0: 0.05, z0: 9.7, x1: 1.45, z1: 9.7, y: UP }],
  };
}

function noblePlan(R) {
  const W = 20, D = 14, UP = 3.8;
  const four = R() < 0.7;
  return {
    W, D, door: { x: 0, w: 1.8, h: 2.8, double: true }, up: UP,
    levels: [
      {
        y: 0, ceil: UP - 0.2, floor: [[-W / 2, W / 2, 0, D]],
        rooms: [room('hall', 'Great hall', -3.5, 3.5, 0, D), room('sitting', 'Sitting room', -W / 2, -3.5, 0, 8), room('library', 'Library', -W / 2, -3.5, 8, D),
          room('dining', 'Dining room', 3.5, W / 2, 0, 8), room('charging', 'Charging room', 3.5, W / 2, 8, D)],
        // (the hall rises through both floors: see `void` below)
        walls: [wallZ(-3.5, 0, D, [[1.5, 2.9], [10.5, 11.9]]), wallZ(3.5, 0, D, [[1.5, 2.9], [10.5, 11.9]]), wallX(8, -W / 2, -3.5), wallX(8, 3.5, W / 2)],
        items: [
          // the great hall
          it('runner', 0, 2.0, 0, { w: 1.6, d: 3.9, room: 'hall' }),
          it('plant', -3.0, 0.6, 0, { room: 'hall' }), it('plant', 3.0, 0.6, 0, { room: 'hall' }),
          it('console', -3.28, 6.0, H, { room: 'hall' }), it('console', 3.28, 6.0, -H, { room: 'hall' }),
          it('bench', 0, 13.7, PI, { room: 'hall' }),
          it('plant', -3.0, 13.5, 0, { room: 'hall' }), it('plant', 3.0, 13.5, 0, { room: 'hall' }),
          it('tapestry', 0, 13.93, PI, { y: 3.2, room: 'hall' }),
          it('chandelier', 0, 3.0, 0, { y: 2 * UP - 1.6, room: 'hall' }),
          it('lamp_wall', -2.3, 10.05, 0, { y: 2.4, room: 'hall' }), it('lamp_wall', 2.3, 10.05, 0, { y: 2.4, room: 'hall' }),
          // the sitting room
          it('fireplace_grand', -9.64, 4, H, { room: 'sitting' }),
          it('rug', -7.8, 4, 0, { w: 4.0, d: 3.8, room: 'sitting' }),
          it('table_low', -8.0, 4, H, { room: 'sitting' }),
          it('sofa_grand', -6.3, 4, -H, { room: 'sitting' }),
          it('armchair', -8.0, 1.6, 0, { room: 'sitting' }), it('armchair', -8.0, 6.4, PI, { room: 'sitting' }),
          it('bookcase', -9.0, 7.8, PI, { room: 'sitting' }), it('bookcase', -7.8, 7.8, PI, { room: 'sitting' }),
          it('lamp_stand', -4.3, 7.4, 0, { room: 'sitting' }), it('lamp_stand', -4.3, 0.6, 0, { room: 'sitting' }),
          it('plant', -9.6, 0.6, 0, { room: 'sitting' }), it('plant', -9.6, 7.15, 0, { room: 'sitting' }),
          it('chandelier', -6.75, 4, 0, { room: 'sitting' }),
          // the library
          ...[9.2, 10.4, 11.6, 12.8].map((z) => it('bookcase', -9.8, z, H, { room: 'library' })),
          ...[-8.4, -7.2, -6.0, -4.8].map((x) => it('bookcase', x, 13.8, PI, { room: 'library' })),
          it('rug', -6.8, 11, 0, { w: 3.2, d: 2.6, room: 'library' }),
          it('desk_grand', -6.8, 10.6, PI, { room: 'library' }),
          it('chair', -6.8, 11.5, PI, { room: 'library' }),
          it('armchair', -8.6, 12.6, 0, { room: 'library' }),
          it('globe', -4.4, 9.0, 0, { room: 'library' }),
          it('wall_map', -6.8, 8.06, 0, { y: 2.0, room: 'library' }),
          it('lamp_stand', -5.4, 12.6, 0, { room: 'library' }),
          it('lamp_hang', -6.75, 11, 0, { room: 'library' }),
          // the dining room
          it('rug', 6.75, 4, 0, { w: 4.6, d: 3.0, room: 'dining' }),
          it('table_banquet', 6.75, 4, 0, { room: 'dining' }),
          ...[5.75, 6.75, 7.75].flatMap((x) => [it('chair', x, 2.75, 0, { room: 'dining' }), it('chair', x, 5.25, PI, { room: 'dining' })]),
          it('chair', 4.6, 4, H, { room: 'dining' }), it('chair', 8.9, 4, -H, { room: 'dining' }),
          it('sideboard_grand', 6.75, 7.72, PI, { room: 'dining' }),
          it('cabinet_glass', 9.75, 4, -H, { room: 'dining' }),
          it('plant', 9.5, 0.6, 0, { room: 'dining' }), it('plant', 9.5, 7.4, 0, { room: 'dining' }),
          it('chandelier', 6.75, 4, 0, { room: 'dining' }),
          // the charging room
          ...[5.0, 6.0, 7.0].map((x) => it('cell_cabinet', x, 13.73, PI, { room: 'charging' })),
          it('workbench', 9.63, 11, -H, { room: 'charging' }),
          it('cell_rack', 9.76, 8.9, -H, { room: 'charging' }),
          it('table_square', 6.5, 10.8, 0, { room: 'charging' }),
          it('stool', 5.6, 10.8, H, { room: 'charging' }), it('stool', 7.4, 10.8, -H, { room: 'charging' }),
          it('shelf', 6.0, 8.06, 0, { y: 1.7, room: 'charging' }),
          it('cell_cabinet', 8.6, 13.73, PI, { room: 'charging' }),
          it('lamp_hang', 6.75, 11, 0, { room: 'charging' }),
        ],
      },
      {
        y: UP, ceil: UP - 0.2,
        // the galleries round the hall's open middle, and both wings
        floor: [[-W / 2, -2.3, 0, D], [2.3, W / 2, 0, D], [-2.3, -1.0, 10, D], [1.0, 2.3, 10, D], [-1.0, 1.0, 10, D]],
        rooms: [room('gallery', 'Gallery', -3.5, 3.5, 0, D), room('bed1', 'Main bedroom', -W / 2, -3.5, 0, 9), room('dressing', 'Dressing room', -W / 2, -3.5, 9, D),
          room('bed2', 'Second bedroom', 3.5, W / 2, 0, 8), room('guest', 'Guest room', 3.5, W / 2, 8, D)],
        walls: [wallZ(-3.5, 0, D, [[6.8, 8.2], [11, 12.4]]), wallX(9, -W / 2, -3.5), wallZ(3.5, 0, D, [[5.8, 7.2], [11, 12.4]]), wallX(8, 3.5, W / 2)],
        items: [
          // the main bedroom
          it('rug', -7.4, 4, 0, { w: 3.8, d: 3.4, room: 'bed1' }),
          it(four ? 'bed_four' : 'bed_double', four ? -8.85 : -8.9, 4, H, { bed: 'owner', room: 'bed1' }),
          it('nightstand', -9.75, 2.5, H, { room: 'bed1' }), it('nightstand', -9.75, 5.5, H, { room: 'bed1' }),
          it('chest', -7.3, 4, -H, { room: 'bed1' }),
          it('wardrobe', -9.0, 8.68, PI, { room: 'bed1' }), it('wardrobe', -7.5, 8.68, PI, { room: 'bed1' }),
          it('dresser', -6.5, 0.27, 0, { room: 'bed1' }),
          it('armchair', -4.6, 1.3, 0, { room: 'bed1' }),
          it('table_round', -4.6, 2.75, 0, { room: 'bed1' }),
          it('screen', -5.6, 6.9, H, { room: 'bed1' }),
          it('lamp_stand', -9.6, 7.4, 0, { room: 'bed1' }),
          it('chandelier', -6.75, 4.5, 0, { room: 'bed1' }),
          // the dressing room
          ...[-9.2, -7.8, -6.4].map((x) => it('wardrobe', x, 13.68, PI, { room: 'dressing' })),
          it('mirror_stand', -9.6, 10.0, H, { room: 'dressing' }),
          it('coat_rack', -5.0, 13.4, 0, { room: 'dressing' }),
          it('chest', -7.0, 9.3, 0, { room: 'dressing' }),
          it('bench', -7.5, 11.5, 0, { room: 'dressing' }),
          it('lamp_hang', -6.75, 11.5, 0, { room: 'dressing' }),
          // the second bedroom
          it('rug', 7.6, 3.8, 0, { w: 3.0, d: 3.0, room: 'bed2' }),
          it('bed_double', 8.9, 3.8, -H, { bed: 'child', room: 'bed2' }),
          it('nightstand', 9.75, 2.4, -H, { room: 'bed2' }), it('nightstand', 9.75, 5.2, -H, { room: 'bed2' }),
          it('wardrobe', 8.6, 7.68, PI, { room: 'bed2' }),
          it('bookcase', 6.8, 7.8, PI, { room: 'bed2' }),
          it('desk', 5.5, 0.35, 0, { room: 'bed2' }),
          it('chair', 5.5, 1.2, PI, { room: 'bed2' }),
          it('lamp_stand', 4.0, 0.5, 0, { room: 'bed2' }),
          it('chandelier', 6.75, 4, 0, { room: 'bed2' }),
          // the guest room
          it('rug', 7.4, 11.2, 0, { w: 3.0, d: 2.6, room: 'guest' }),
          it('bed_single', 8.0, 12.9, PI, { room: 'guest' }),
          it('nightstand', 9.3, 13.7, PI, { room: 'guest' }),
          it('wardrobe', 9.65, 10.0, -H, { room: 'guest' }),
          it('chest', 8.0, 11.55, PI, { room: 'guest' }),
          it('armchair', 5.2, 9.0, 0, { room: 'guest' }),
          it('plant', 4.0, 13.6, 0, { room: 'guest' }),
          it('lamp_hang', 6.75, 11, 0, { room: 'guest' }),
          // the galleries
          it('console', 0, 13.78, PI, { room: 'gallery' }),
          it('plant', -3.1, 13.6, 0, { room: 'gallery' }), it('plant', 3.1, 13.6, 0, { room: 'gallery' }),
        ],
      },
    ],
    // the grand stair climbs the middle of the hall to the back gallery; the hall's middle stays
    // open to its painted ceiling two floors up
    stairs: [{ x0: -1.0, x1: 1.0, z0: 4.0, z1: 10.0, y0: 0, y1: UP }],
    void: { x0: -2.3, x1: 2.3, z0: 0, z1: 10, top: 2 * UP - 0.2 },
    rails: [
      { x0: -2.3, z0: 0, x1: -2.3, z1: 10, y: UP }, { x0: 2.3, z0: 0, x1: 2.3, z1: 10, y: UP },
      { x0: -2.3, z0: 10, x1: -1.0, z1: 10, y: UP }, { x0: 1.0, z0: 10, x1: 2.3, z1: 10, y: UP },
    ],
  };
}

const PLANS = { dump: dumpPlan, common: commonPlan, noble: noblePlan };
export const HOME_GRADES = Object.keys(PLANS);
export const gradeOf = (tier) => (PLANS[tier] ? tier : 'common');

// The whole plan of one house: `grade` (its quarter), `scale` (homeScale of whoever lives there),
// `seed` (the house: its colours and which way round it is laid out, always the same) and `role`
// ('owner' or 'child': the bed that is yours). Everything is in metres, already scaled.
export function homePlan({ grade = 'common', scale = 1, seed = 'home', role = 'owner' } = {}) {
  const R = seeded(`home:${seed}`);
  const base = PLANS[gradeOf(grade)](R);
  const flip = R() < 0.5 ? -1 : 1; // (half the houses are laid out the other way round)
  const s = scale;
  const X = (x) => x * flip * s, Z = (z) => z * s;
  const rect = ([x0, x1, z0, z1]) => [Math.min(X(x0), X(x1)), Math.max(X(x0), X(x1)), Z(z0), Z(z1)];
  const rr = (r) => { const [x0, x1, z0, z1] = rect([r.x0, r.x1, r.z0, r.z1]); return { ...r, x0, x1, z0, z1 }; };
  const seg = (w) => {
    // a wall keeps its doorways measured from its start, so turn it end for end with it
    const a = { x: X(w.x0), z: Z(w.z0) }, b = { x: X(w.x1), z: Z(w.z1) };
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const gaps = (w.gaps || []).map(([g0, g1]) => [g0 * s, g1 * s]);
    if (a.x > b.x || (a.x === b.x && a.z > b.z)) return { x0: b.x, z0: b.z, x1: a.x, z1: a.z, gaps: gaps.map(([g0, g1]) => [len - g1, len - g0]) };
    return { x0: a.x, z0: a.z, x1: b.x, z1: b.z, gaps };
  };
  const turn = (rot) => (flip < 0 ? -rot : rot);
  const wood = WOODS[Math.floor(R() * WOODS.length)];
  const cloth = CLOTHS[Math.floor(R() * CLOTHS.length)], cloth2 = CLOTHS[Math.floor(R() * CLOTHS.length)];
  const g = gradeOf(grade);
  const plaster = PLASTERS[g][Math.floor(R() * PLASTERS[g].length)];
  const floorKind = FLOORS[g][Math.floor(R() * FLOORS[g].length)];
  const bedFor = role === 'child' ? 'child' : 'owner';
  let bed = null;
  const levels = base.levels.map((L, li) => ({
    y: L.y * s, ceil: L.ceil * s,
    floor: L.floor.map(rect),
    rooms: L.rooms.map(rr).map((r) => ({ ...r, y: L.y * s })),
    walls: L.walls.map(seg),
    items: L.items.map((q) => {
      const o = { ...q, x: X(q.x), z: Z(q.z), rot: turn(q.rot), level: li, s };
      if (q.y !== undefined) o.y = q.y * s;
      if (q.w !== undefined) o.w = q.w * s;
      if (q.d !== undefined) o.d = q.d * s;
      if (q.bed && (q.bed === bedFor || (!bed && q === L.items.find((p) => p.bed)))) bed = o;
      return o;
    }),
  }));
  // the inner walls are WALL_T thick about their lines: anything set against one stands off its face
  for (const L of levels) for (const q of L.items) settle(q, L.walls, WALL_T * s);
  // (a one-room shack has only the one bed, whoever you are)
  if (!bed) bed = levels.flatMap((L) => L.items).find((q) => BEDS.has(q.kind));
  const stairs = base.stairs.map((st) => { const [x0, x1, z0, z1] = rect([st.x0, st.x1, st.z0, st.z1]); return { x0, x1, z0, z1, y0: st.y0 * s, y1: st.y1 * s }; });
  const rails = base.rails.map((r) => ({ ...seg(r), y: r.y * s }));
  const hollow = base.void && (() => { const [x0, x1, z0, z1] = rect([base.void.x0, base.void.x1, base.void.z0, base.void.z1]); return { x0, x1, z0, z1, top: base.void.top * s }; })();
  return {
    grade: g, scale: s, W: base.W * s, D: base.D * s, up: base.up * s, flip,
    door: { x: X(base.door.x), w: base.door.w * s, h: base.door.h * s, double: !!base.door.double },
    levels, stairs, rails, void: hollow, bed,
    look: { wood, cloth, cloth2, plaster, floor: floorKind },
  };
}

// how thick the walls between rooms are (the outer walls stand outside the house's rect)
export const WALL_T = 0.16;
// Move a piece out of any inner wall it stands in, to rest against the wall's face
function settle(q, walls, t) {
  for (const w of walls) {
    const [x0, x1, z0, z1] = footprint(q);
    if (w.x0 === w.x1) {
      if (z1 <= w.z0 || z0 >= w.z1) continue;
      if (x1 > w.x0 - t / 2 && x0 < w.x0 + t / 2) q.x += q.x < w.x0 ? w.x0 - t / 2 - x1 : w.x0 + t / 2 - x0;
    } else {
      if (x1 <= w.x0 || x0 >= w.x1) continue;
      if (z1 > w.z0 - t / 2 && z0 < w.z0 + t / 2) q.z += q.z < w.z0 ? w.z0 - t / 2 - z1 : w.z0 + t / 2 - z0;
    }
  }
}

// ---------- standing and the ceiling ----------
const inR = ([x0, x1, z0, z1], x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1;
const STEPS = 16;
// how high the stair's tread is at (x, z): it rises in STEPS even steps from y0 to y1 along z
function stairAt(plan, x, z) {
  for (const st of plan.stairs) {
    if (x < st.x0 || x > st.x1 || z < st.z0 || z > st.z1) continue;
    const k = (z - st.z0) / (st.z1 - st.z0); // 0 at z0, 1 at z1
    const up = st.y1 > st.y0 ? k : 1 - k; // how far up from the low end
    const lo = Math.min(st.y0, st.y1), hi = Math.max(st.y0, st.y1);
    return lo + (Math.min(STEPS, Math.floor(up * STEPS) + 1) / STEPS) * (hi - lo);
  }
  return null;
}
// Where you stand at (x, z), coming from height fromY: on the stair under you, on an upper floor if
// you are up on it (or close under its edge, stepping up), else on the floor below
export function homeStandAt(plan, x, z, fromY = 0) {
  const st = stairAt(plan, x, z);
  if (st !== null) return st;
  let best = 0;
  for (const L of plan.levels) if (L.y > best && fromY > L.y - 0.9 * plan.scale && L.floor.some((r) => inR(r, x, z))) best = L.y;
  return best;
}
// the ceiling over (x, z) for someone standing at height y
export function homeRoofAt(plan, x, z, y = 0) {
  const lv = plan.levels;
  let i = 0;
  while (i + 1 < lv.length && y > lv[i + 1].y - 0.9 * plan.scale) i++;
  const next = lv[i + 1];
  if (next && !next.floor.some((r) => inR(r, x, z))) {
    // the stair's hole, or the hall open two floors high
    if (plan.void && inR([plan.void.x0, plan.void.x1, plan.void.z0, plan.void.z1], x, z)) return plan.void.top;
    return next.y + next.ceil;
  }
  return lv[i].y + lv[i].ceil;
}
// the room you are in (on your floor), or null
export function homeRoomAt(plan, x, z, y = 0) {
  let i = 0;
  while (i + 1 < plan.levels.length && y > plan.levels[i + 1].y - 0.9 * plan.scale) i++;
  return plan.levels[i].rooms.find((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) || null;
}
// A piece's footprint on the floor: [x0, x1, z0, z1] (a quarter turn swaps its width and depth)
export function footprint(q) {
  const [w0, d0] = PIECES[q.kind];
  const w = (q.w ?? w0 * q.s), d = (q.d ?? d0 * q.s);
  const side = Math.abs(Math.sin(q.rot)) > 0.7;
  const hw = (side ? d : w) / 2, hd = (side ? w : d) / 2;
  return [q.x - hw, q.x + hw, q.z - hd, q.z + hd];
}
