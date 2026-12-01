// Badges: a guild's emblem, put together from pieces the game provides (like a crest builder). A
// player never uploads a picture: they pick a shape, a pattern, a symbol and three colours from the
// lists below, and the badge is drawn from those choices. No religious symbols are in the lists.
// The same pieces can make a nation's flag later. Shared by the game and the server.
//
// A badge is stored as { shape, pattern, symbol, colors: [field, pattern, symbol] } of the ids below.

// ---------- shapes (outlines in a 100 x 100 box) ----------
export const SHAPES = [
  { id: 'shield', name: 'Shield', d: 'M10 8 H90 V48 C90 75 70 90 50 98 C30 90 10 75 10 48 Z' },
  { id: 'heater', name: 'Heater', d: 'M50 4 C72 8 88 18 88 34 C88 62 68 84 50 97 C32 84 12 62 12 34 C12 18 28 8 50 4 Z' },
  { id: 'crest', name: 'Crest', d: 'M10 14 Q30 2 50 12 Q70 2 90 14 V50 C90 76 70 90 50 98 C30 90 10 76 10 50 Z' },
  { id: 'round', name: 'Round', d: 'M50 6 A44 44 0 1 1 49.9 6 Z' },
  { id: 'banner', name: 'Banner', d: 'M14 6 H86 V94 L50 76 L14 94 Z' },
  { id: 'hexagon', name: 'Hexagon', d: 'M50 4 L90 27 V73 L50 96 L10 73 V27 Z' },
  { id: 'diamond', name: 'Diamond', d: 'M50 3 L95 50 L50 97 L5 50 Z' },
  { id: 'fort', name: 'Fort', d: 'M32 5 H68 L95 32 V68 L68 95 H32 L5 68 V32 Z' },
  { id: 'square', name: 'Square', d: 'M14 8 H86 Q92 8 92 14 V86 Q92 92 86 92 H14 Q8 92 8 86 V14 Q8 8 14 8 Z' },
];

// ---------- patterns (drawn in the second colour, inside the shape) ----------
const checks = () => { let d = ''; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) d += `M${i * 20} ${j * 20} h20 v20 h-20 Z `; return d; };
export const PATTERNS = [
  { id: 'plain', name: 'Plain', d: '' },
  { id: 'halves', name: 'Halves', d: 'M50 0 H100 V100 H50 Z' },
  { id: 'bands', name: 'Top and bottom', d: 'M0 52 H100 V100 H0 Z' },
  { id: 'chevron', name: 'Chevron', d: 'M0 72 L50 38 L100 72 V92 L50 58 L0 92 Z' },
  { id: 'diagonal', name: 'Diagonal', d: 'M100 0 V100 H0 Z' },
  { id: 'stripes', name: 'Stripes', d: 'M14 0 h14 v100 h-14 Z M43 0 h14 v100 h-14 Z M72 0 h14 v100 h-14 Z' },
  { id: 'checks', name: 'Checks', d: checks() },
  { id: 'wave', name: 'Waves', d: 'M0 58 Q12.5 48 25 58 T50 58 T75 58 T100 58 V100 H0 Z' },
  { id: 'roundel', name: 'Roundel', d: 'M50 20 A31 31 0 1 1 49.9 20 Z' },
  { id: 'border', name: 'Border', border: true },
];

// ---------- symbols (in the third colour, in the middle) ----------
// Each is a list of parts: { d } filled (holes cut by even-odd), or { d, w } drawn as a line w wide.
const poly = (n, r1, r2, turn = -Math.PI / 2) => {
  let d = '';
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? r2 : r1, a = turn + (i * Math.PI) / n; d += `${i ? 'L' : 'M'}${(50 + r * Math.cos(a)).toFixed(1)} ${(50 + r * Math.sin(a)).toFixed(1)} `; }
  return `${d}Z`;
};
const circle = (x, y, r) => `M${x - r} ${y} A${r} ${r} 0 1 0 ${x + r} ${y} A${r} ${r} 0 1 0 ${x - r} ${y} Z`;
const SWORD = 'M47 18 L50 10 L53 18 V62 H47 Z M35 62 H65 V67 H35 Z M48 67 H52 V80 H48 Z ' + circle(50, 83, 4);
export const SYMBOLS = [
  { id: 'none', name: 'None', parts: [] },
  { id: 'sword', name: 'Sword', parts: [{ d: SWORD }] },
  { id: 'swords', name: 'Crossed swords', parts: [{ d: SWORD, t: 'rotate(38 50 50)' }, { d: SWORD, t: 'rotate(-38 50 50)' }] },
  { id: 'axe', name: 'Axe', parts: [{ d: 'M47 16 H53 V86 H47 Z M53 22 C70 20 79 30 80 46 C71 43 62 45 53 50 Z M47 28 L37 35 L47 41 Z' }] },
  { id: 'hammer', name: 'War hammer', parts: [{ d: 'M26 20 H74 V40 H26 Z M46 40 H54 V88 H46 Z' }] },
  { id: 'spear', name: 'Spear', parts: [{ d: 'M48.5 28 H51.5 V90 H48.5 Z M50 8 L58 28 H42 Z' }] },
  { id: 'bow', name: 'Bow and arrow', parts: [{ d: 'M36 14 C64 28 64 72 36 86', w: 5 }, { d: 'M37 15 V85', w: 1.6 }, { d: 'M26 49 H72 V52 H26 Z M72 44 L84 50.5 L72 57 Z M26 50.5 L19 43 H27 Z M26 50.5 L19 58 H27 Z' }] },
  { id: 'crown', name: 'Crown', parts: [{ d: 'M24 68 L19 32 L36 48 L50 24 L64 48 L81 32 L76 68 Z M24 72 H76 V81 H24 Z' }] },
  { id: 'tower', name: 'Tower', parts: [{ d: 'M32 86 V40 H68 V86 Z M45 86 V72 A5 5 0 0 1 55 72 V86 Z M29 41 V26 H36 V32 H43 V26 H57 V32 H64 V26 H71 V41 Z' }] },
  { id: 'anvil', name: 'Anvil', parts: [{ d: 'M18 32 H74 C81 32 87 37 89 44 C81 44 75 46 70 50 H62 V62 H71 V72 H29 V62 H38 V50 C29 50 22 43 18 32 Z' }] },
  { id: 'key', name: 'Key', parts: [{ d: `${circle(50, 27, 13)} ${circle(50, 27, 6)}` }, { d: 'M47 38 H53 V86 H47 Z M53 70 H63 V75 H53 Z M53 79 H60 V84 H53 Z' }] },
  { id: 'gem', name: 'Gem', parts: [{ d: 'M28 36 L40 20 H60 L72 36 L50 84 Z M33 37 H67 L50 76 Z' }] },
  { id: 'hourglass', name: 'Hourglass', parts: [{ d: 'M30 12 H70 V19 C70 34 56 44 54 50 C56 56 70 66 70 81 V88 H30 V81 C30 66 44 56 46 50 C44 44 30 34 30 19 Z' }] },
  { id: 'dragon', name: 'Dragon', parts: [{ d: `M16 62 L32 46 L28 26 L43 38 L52 22 L58 39 C71 39 81 46 86 54 L71 57 L82 64 L64 65 C56 74 43 76 35 71 L28 82 L26 67 Z ${circle(57, 48, 3.5)}` }] },
  { id: 'wolf', name: 'Ashfang', parts: [{ d: 'M50 86 L33 66 L27 42 L23 14 L40 31 H60 L77 14 L73 42 L67 66 Z M37 47 L46 52 L38 55 Z M63 47 L54 52 L62 55 Z M46 68 H54 L50 74 Z' }] },
  { id: 'lion', name: 'Sunmane', parts: [{ d: `${poly(12, 38, 28)} ${circle(50, 50, 21)}` }, { d: `${circle(50, 50, 17)} ${circle(43, 46, 2.8)} ${circle(57, 46, 2.8)} M46 55 H54 L50 60 Z` }] },
  { id: 'eagle', name: 'Emberwing', parts: [{ d: 'M50 28 C46 28 44 32 46 37 L40 40 C30 30 18 26 7 28 C15 32 20 36 22 40 C16 40 12 44 11 47 C19 46 26 48 30 50 C26 52 24 56 23 59 C31 57 38 55 44 57 L42 76 L46 72 L50 82 L54 72 L58 76 L56 57 C62 55 69 57 77 59 C76 56 74 52 70 50 C74 48 81 46 89 47 C88 44 84 40 78 40 C80 36 85 32 93 28 C82 26 70 30 60 40 L54 37 C56 32 54 28 50 28 Z' }] },
  { id: 'serpent', name: 'Serpent', parts: [{ d: 'M64 24 C40 18 28 38 46 47 C63 56 63 74 36 78', w: 9 }, { d: circle(66, 23, 7.5) }] },
  { id: 'paw', name: 'Paw', parts: [{ d: `M50 50 C62 50 72 62 70 72 C68 82 58 78 50 78 C42 78 32 82 30 72 C28 62 38 50 50 50 Z ${circle(28, 46, 7)} ${circle(41, 31, 7.5)} ${circle(59, 31, 7.5)} ${circle(72, 46, 7)}` }] },
  { id: 'claws', name: 'Claw marks', parts: [{ d: 'M30 18 C38 40 38 62 28 84', w: 6 }, { d: 'M50 14 C58 38 58 62 48 86', w: 6 }, { d: 'M70 18 C78 40 78 62 68 84', w: 6 }] },
  { id: 'skull', name: 'Skull', parts: [{ d: `M50 14 C30 14 20 28 20 44 C20 56 26 62 32 64 V78 H68 V64 C74 62 80 56 80 44 C80 28 70 14 50 14 Z ${circle(38, 45, 7)} ${circle(62, 45, 7)} M50 53 L45 62 H55 Z M42 70 h3 v8 h-3 Z M48.5 70 h3 v8 h-3 Z M55 70 h3 v8 h-3 Z` }] },
  { id: 'wing', name: 'Wing', parts: [{ d: 'M22 80 C22 50 40 26 80 16 C72 24 67 29 67 34 C73 32 79 32 86 34 C78 38 71 42 69 46 C75 46 81 48 86 52 C76 54 67 56 61 60 C65 62 69 66 71 70 C58 70 46 72 38 80 Z' }] },
  { id: 'feather', name: 'Feather', parts: [{ d: 'M68 12 C40 22 28 50 34 74 L26 88 L31 90 L39 78 C64 74 76 42 68 12 Z' }] },
  { id: 'tree', name: 'Tree', parts: [{ d: 'M50 14 C66 14 76 27 74 41 C83 45 83 62 70 64 H30 C17 62 17 45 26 41 C24 27 34 14 50 14 Z M45 63 H55 V88 H45 Z' }] },
  { id: 'leaf', name: 'Leaf', parts: [{ d: 'M50 10 C73 30 77 58 50 90 C23 58 27 30 50 10 Z M49 26 h2 v58 h-2 Z' }] },
  { id: 'mountain', name: 'Mountain', parts: [{ d: 'M8 82 L38 32 L50 50 L62 36 L92 82 Z' }] },
  { id: 'flame', name: 'Flame', parts: [{ d: 'M50 10 C58 27 73 35 73 56 C73 73 62 86 50 88 C38 86 27 73 27 56 C27 43 35 37 40 27 C42 37 46 42 50 44 C50 34 48 22 50 10 Z' }] },
  { id: 'waves', name: 'Waves', parts: [0, 16, 32].map((y) => ({ d: `M10 ${30 + y} Q20 ${22 + y} 30 ${30 + y} T50 ${30 + y} T70 ${30 + y} T90 ${30 + y}`, w: 6 })) },
  { id: 'lightning', name: 'Lightning', parts: [{ d: 'M57 8 L27 54 H46 L39 92 L73 41 H54 L63 8 Z' }] },
  { id: 'sun', name: 'Sun', parts: [{ d: `${poly(12, 40, 25)}` }, { d: circle(50, 50, 18) }] },
  { id: 'star', name: 'Star', parts: [{ d: poly(5, 40, 17) }] },
  { id: 'snow', name: 'Snowflake', parts: [0, 60, 120].map((a) => ({ d: 'M50 12 V88 M42 20 L50 28 L58 20 M42 80 L50 72 L58 80', w: 5, t: `rotate(${a} 50 50)` })) },
  { id: 'horseshoe', name: 'Horseshoe', parts: [{ d: 'M32 24 V52 C32 80 68 80 68 52 V24', w: 11 }] },
];

// ---------- colours ----------
export const COLOURS = [
  { id: 'crimson', name: 'Crimson', hex: '#a8232c' },
  { id: 'scarlet', name: 'Scarlet', hex: '#dd4a34' },
  { id: 'amber', name: 'Amber', hex: '#e38a24' },
  { id: 'gold', name: 'Gold', hex: '#e6bd3c' },
  { id: 'cream', name: 'Cream', hex: '#efe4c6' },
  { id: 'white', name: 'White', hex: '#f6f6f1' },
  { id: 'silver', name: 'Silver', hex: '#aeb5be' },
  { id: 'slate', name: 'Slate', hex: '#4a5260' },
  { id: 'black', name: 'Black', hex: '#17171b' },
  { id: 'forest', name: 'Forest', hex: '#2d6638' },
  { id: 'emerald', name: 'Emerald', hex: '#3aa267' },
  { id: 'teal', name: 'Teal', hex: '#22827f' },
  { id: 'sky', name: 'Sky', hex: '#4b9fd6' },
  { id: 'royal', name: 'Royal blue', hex: '#26489e' },
  { id: 'violet', name: 'Violet', hex: '#673896' },
  { id: 'rose', name: 'Rose', hex: '#c65687' },
  { id: 'brown', name: 'Brown', hex: '#744627' },
];
// ready-made colour schemes: [field, pattern, symbol]
export const SCHEMES = [
  { id: 'royal', name: 'Royal', colors: ['royal', 'sky', 'gold'] },
  { id: 'blood', name: 'Blood and gold', colors: ['crimson', 'black', 'gold'] },
  { id: 'forest', name: 'Forest', colors: ['forest', 'brown', 'cream'] },
  { id: 'frost', name: 'Frost', colors: ['sky', 'white', 'royal'] },
  { id: 'night', name: 'Night', colors: ['black', 'slate', 'silver'] },
  { id: 'ember', name: 'Ember', colors: ['scarlet', 'amber', 'black'] },
  { id: 'sea', name: 'Sea', colors: ['teal', 'royal', 'cream'] },
  { id: 'dusk', name: 'Dusk', colors: ['violet', 'black', 'gold'] },
  { id: 'meadow', name: 'Meadow', colors: ['emerald', 'cream', 'forest'] },
  { id: 'iron', name: 'Iron', colors: ['slate', 'silver', 'scarlet'] },
  { id: 'sand', name: 'Sand', colors: ['cream', 'amber', 'brown'] },
  { id: 'bloom', name: 'Bloom', colors: ['rose', 'white', 'violet'] },
];

const byId = (list, id) => list.find((x) => x.id === id) || null;
export const shapeOf = (id) => byId(SHAPES, id);
export const patternOf = (id) => byId(PATTERNS, id);
export const symbolOf = (id) => byId(SYMBOLS, id);
export const colourOf = (id) => byId(COLOURS, id);

// a badge for something that has none yet (an old guild): picked from its number, so it never changes
export function defaultBadge(n = 0) {
  const k = Math.abs(Number(n) || 0);
  return { shape: SHAPES[k % SHAPES.length].id, pattern: PATTERNS[(k * 3) % PATTERNS.length].id, symbol: SYMBOLS[1 + ((k * 7) % (SYMBOLS.length - 1))].id, colors: [...SCHEMES[(k * 5) % SCHEMES.length].colors] };
}

// Check a badge someone made: only the pieces on offer. Returns { badge } or { error }.
export function cleanBadge(raw) {
  const b = raw && typeof raw === 'object' ? raw : null;
  if (!b) return { error: 'Make a badge first.' };
  if (!shapeOf(b.shape)) return { error: 'Choose a shape for the badge.' };
  if (!patternOf(b.pattern)) return { error: 'Choose a pattern for the badge.' };
  if (!symbolOf(b.symbol)) return { error: 'Choose a symbol for the badge.' };
  const colors = Array.isArray(b.colors) ? b.colors.slice(0, 3).map(String) : [];
  if (colors.length !== 3 || colors.some((c) => !colourOf(c))) return { error: 'Choose the badge\'s three colours.' };
  if (b.pattern !== 'plain' && colors[1] === colors[0]) return { error: 'Give the pattern a different colour from the background, or it won\'t show.' };
  if (b.symbol !== 'none' && colors[2] === colors[0]) return { error: 'Give the symbol a different colour from the background, or it won\'t show.' };
  return { badge: { shape: b.shape, pattern: b.pattern, symbol: b.symbol, colors } };
}

// dark outline for light colours, light for dark ones
const light = (hex) => { const n = parseInt(hex.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150; };
let clipN = 0;
// The badge drawn as an SVG (a string, for a page). `size` in pixels. A bad or missing badge draws
// a plain grey shield.
export function badgeSvg(raw, size = 64, label = '') {
  const b = cleanBadge(raw).badge || { shape: 'shield', pattern: 'plain', symbol: 'none', colors: ['slate', 'slate', 'silver'] };
  const [f, p, s] = b.colors.map((c) => colourOf(c).hex);
  const shape = shapeOf(b.shape).d, pat = patternOf(b.pattern), sym = symbolOf(b.symbol);
  const id = `bdg${++clipN}`;
  const edge = light(s) ? '#1a1a1a' : '#f4f0e4';
  const pattern = pat.border ? `<path d="${shape}" fill="none" stroke="${p}" stroke-width="18"/>` : pat.d ? `<path d="${pat.d}" fill="${p}"/>` : '';
  const parts = sym.parts.map((q) => (q.w
    ? `<path d="${q.d}" fill="none" stroke="${s}" stroke-width="${q.w}" stroke-linecap="round" stroke-linejoin="round"${q.t ? ` transform="${q.t}"` : ''}/>`
    : `<path d="${q.d}" fill="${s}" fill-rule="evenodd" stroke="${edge}" stroke-opacity="0.45" stroke-width="2" paint-order="stroke"${q.t ? ` transform="${q.t}"` : ''}/>`)).join('');
  return `<svg class="badge-svg" viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${label ? String(label).replace(/[<>&"]/g, '') : 'Badge'}"><defs><clipPath id="${id}"><path d="${shape}"/></clipPath></defs>`
    + `<path d="${shape}" fill="${f}"/><g clip-path="url(#${id})">${pattern}</g>`
    + `<g transform="translate(50 51) scale(0.64) translate(-50 -50)">${parts}</g>`
    + `<path d="${shape}" fill="none" stroke="rgba(0,0,0,0.55)" stroke-width="3"/></svg>`;
}
