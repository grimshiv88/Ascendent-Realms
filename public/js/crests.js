// Painted crests for skills and spells (Mohammed, 2026-12-01: every skill's picture precise and
// distinct). A crest is drawn once on a small canvas and kept as an image:
//  - its frame is the skill's rank: iron (F, E), bronze (D, C), silver (B, A), gold (S), gold set
//    with violet stones (SS), and a shining frame of many colours (SSS);
//  - its ground is its element's colours, with the element's own mark faint behind (flames, waves,
//    zig-zag lightning, leaves, stones, wind curls, rays, a dark crescent, coins, steel lines);
//  - in front is what it does: a blade cutting (strike), a ring of cuts (sweep), a shot flying
//    (bolt), chevrons rushing (dash), a rising drop with sparks (heal), a shield (guard), rising
//    blades (war cry), a star (magic), a broken ring of chain (holding a foe), a ray (beam), a
//    burst, a ring wave (nova);
//  - its letter rank sits in a small badge in the corner.
// Symbols only: no faces, no living things, no signs of any faith.
const SIZE = 128;
const cache = new Map();

const PALETTES = {
  Fire: ['#fff0a0', '#ff8a1a', '#a0240a', '#2a0804'],
  Water: ['#d8f6ff', '#36a8e8', '#0a3a7a', '#04101e'],
  Lightning: ['#fffbe0', '#ffe03a', '#6a4ac8', '#120a2a'],
  Nature: ['#e8ffc0', '#5ac83a', '#1a5a1a', '#06140a'],
  Earth: ['#f8e2b0', '#c08640', '#5a3414', '#1a0c04'],
  Wind: ['#f4fffa', '#8ae8d0', '#1e6a68', '#061a1a'],
  Light: ['#ffffff', '#ffe9a0', '#c09a3a', '#3a2a0c'],
  Shadow: ['#f0d8ff', '#9a5ae8', '#3a1468', '#0a0414'],
  Gold: ['#fff6c8', '#f0c040', '#8a5a10', '#201004'],
  Steel: ['#ffffff', '#b8c4d4', '#4a5464', '#10141a'],
};
const palette = (el) => PALETTES[el === 'Dark' ? 'Shadow' : el] || PALETTES.Steel; // ('Dark' is the old name of Shadow)
// the frame by rank: [light, mid, dark] metal and whether it carries stones or shines
const FRAMES = {
  F: ['#b8bcc2', '#6b6f75', '#2a2c30'], E: ['#c4c8cc', '#767a80', '#2e3034'],
  D: ['#f0c890', '#a8743a', '#40240c'], C: ['#ffd8a0', '#b88040', '#4a2a0e'],
  B: ['#ffffff', '#c0c8d4', '#4a5260'], A: ['#ffffff', '#d4dce8', '#525a68'],
  S: ['#fff6c0', '#f0c040', '#6a4410'], SS: ['#fff6c0', '#f0c040', '#6a4410'], SSS: ['#ffffff', '#f0d060', '#6a4410'],
};
const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => { let x = seed || 1; return () => ((x = Math.imul(x ^ (x >>> 15), 2246822519) + 0x9e3779b9 >>> 0) / 4294967296); };

// the kind of blow or shot, read from the skill's name, so skills of one type still look different
const VARIANTS = [
  [/pierc|thrust|stab|lunge|heartseek|rebar|pitchfork|impale/i, { strike: 'thrust', dash: 'thrust' }],
  [/smash|hammer|slam|crush|stomp|quake|anvil|maul|skull|titan|primordial|break|forge|drop/i, { strike: 'smash', sweep: 'crack', dash: 'dive' }],
  [/double|twin|dance|fangs|cross/i, { strike: 'twin', sweep: 'twin' }],
  [/bash|pommel|tackle|gut|punch|jab|knuckle|fist|shove|ram|shoulder/i, { strike: 'bash', dash: 'bash' }],
  [/cleave|harvest|reap|guillotine|execution|chisel|split/i, { strike: 'axe', sweep: 'axe' }],
  [/arrow|shot|sniper|harpoon|bounty|scatter/i, { bolt: 'arrow' }],
  [/rock|boulder|pebble|sling|stone|petrif/i, { bolt: 'rock', strike: 'smash' }],
  [/coin|gold|fortune|tax|bribe|railgun|market|ledger|invest|haggle/i, { bolt: 'coin', strike: 'coin', sweep: 'coin', buff: 'coin', dash: 'coin', chain: 'coin' }],
  [/knife|dagger|dart|needle|shard|spike|javelin|spear|lance|fang|spit/i, { bolt: 'blade' }],
  [/storm|blizzard|tornado|whirl|maelstrom|cyclone|gale|eye of/i, { sweep: 'cyclone', bolt: 'cyclone' }],
  [/ring|nova|burst|shockwave|dome|field|flash/i, { sweep: 'nova', chain: 'nova' }],
  [/leap|dive|meteor|fall|comet|starfall|heaven/i, { dash: 'dive', sweep: 'dive', bolt: 'dive' }],
  [/step|roll|evasive|glide|walk|sidestep|phantom/i, { dash: 'swerve' }],
  [/feast|bread|meal|balm|honey|sap|water|spring|tears/i, { heal: 'cell' }],
  [/meditat|rest|breath|calm|night|prayer/i, { heal: 'calm', buff: 'calm' }],
  [/focus|mark|predator|hunter/i, { buff: 'target' }],
  [/trap|net|root|tangle|weed|bramble|bind|cage|prison|well|whirlpool/i, { chain: 'net' }],
  [/freez|frost|frozen|ice|glacier|time|eternity/i, { chain: 'crystal' }],
];
// what a skill does, as one of the crest's glyphs
export function skillGlyph(s) {
  const base = baseGlyph(s);
  for (const [re, by] of VARIANTS) if (re.test(s?.name || '') && by[base]) return by[base];
  return base;
}
function baseGlyph(s) {
  if (!s) return 'strike';
  if (s.kind === 'freeze' || ((s.hold || s.stun) && s.type !== 'buff' && s.type !== 'heal' && s.type !== 'dash' && !s.mult)) return 'chain';
  if (s.type === 'buff') return s.stat === 'def' ? 'guard' : s.stat === 'matk' ? 'star' : 'rise';
  if (s.kind === 'fury') return 'rise';
  if (s.kind === 'ward') return 'guard';
  if (s.kind === 'devour') return 'chain';
  if (s.kind === 'appraise') return 'eye-free';
  return s.type || s.kind || 'strike';
}
const SPELL_GLYPH = { bolt: 'bolt', beam: 'beam', burst: 'burst', nova: 'nova', heal: 'heal', ward: 'guard', empower: 'star' };

// ---------- painting ----------
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function frame(g, rank) {
  const [hi, mid, lo] = FRAMES[rank] || FRAMES.F;
  // the outer bevel: light from the top left
  const grad = g.createLinearGradient(0, 0, SIZE, SIZE);
  if (rank === 'SSS') { grad.addColorStop(0, '#fff6c0'); grad.addColorStop(0.3, '#ff9ad0'); grad.addColorStop(0.55, '#8ad8ff'); grad.addColorStop(0.8, '#c0ff9a'); grad.addColorStop(1, '#f0c040'); }
  else { grad.addColorStop(0, hi); grad.addColorStop(0.45, mid); grad.addColorStop(1, lo); }
  roundRect(g, 2, 2, SIZE - 4, SIZE - 4, 18);
  g.fillStyle = grad; g.fill();
  g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.stroke();
  // the inner bevel, the other way round, so the frame reads as raised metal
  const inner = g.createLinearGradient(0, SIZE, SIZE, 0);
  inner.addColorStop(0, hi); inner.addColorStop(0.5, mid); inner.addColorStop(1, lo);
  roundRect(g, 9, 9, SIZE - 18, SIZE - 18, 12);
  g.fillStyle = inner; g.fill();
  // rivets in the corners (gold and better carry stones)
  const stones = rank === 'SS' ? '#b06aff' : rank === 'SSS' ? '#ffffff' : null;
  for (const [x, y] of [[10, 10], [SIZE - 10, 10], [10, SIZE - 10], [SIZE - 10, SIZE - 10]]) {
    g.beginPath(); g.arc(x, y, stones ? 4.2 : 2.6, 0, Math.PI * 2);
    const r = g.createRadialGradient(x - 1, y - 1, 0.5, x, y, stones ? 4.2 : 2.6);
    r.addColorStop(0, '#ffffff'); r.addColorStop(1, stones || lo);
    g.fillStyle = r; g.fill();
  }
}
function ground(g, el, rnd) {
  const [hi, mid, dark, deep] = palette(el);
  g.save();
  roundRect(g, 13, 13, SIZE - 26, SIZE - 26, 9);
  g.clip();
  const r = g.createRadialGradient(SIZE * 0.5, SIZE * 0.45, 4, SIZE * 0.5, SIZE * 0.5, SIZE * 0.62);
  r.addColorStop(0, mid); r.addColorStop(0.45, dark); r.addColorStop(1, deep);
  g.fillStyle = r; g.fillRect(0, 0, SIZE, SIZE);
  // the element's own mark, faint and large behind
  g.globalAlpha = 0.22; g.strokeStyle = hi; g.fillStyle = hi; g.lineWidth = 3;
  motif(g, el, rnd);
  g.globalAlpha = 1;
  // a soft light from above, a darker rim below
  const v = g.createLinearGradient(0, 13, 0, SIZE - 13);
  v.addColorStop(0, 'rgba(255,255,255,0.16)'); v.addColorStop(0.5, 'rgba(255,255,255,0)'); v.addColorStop(1, 'rgba(0,0,0,0.35)');
  g.fillStyle = v; g.fillRect(0, 0, SIZE, SIZE);
  g.restore();
  // an inner shadow line under the frame
  roundRect(g, 13, 13, SIZE - 26, SIZE - 26, 9);
  g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.stroke();
}
function motif(g, el, rnd) {
  const c = SIZE / 2;
  switch (el) {
    case 'Fire':
      for (let i = 0; i < 5; i++) { const x = 18 + i * 23 + rnd() * 6, h = 40 + rnd() * 40; g.beginPath(); g.moveTo(x - 12, SIZE); g.quadraticCurveTo(x - 14, SIZE - h * 0.6, x + rnd() * 6, SIZE - h); g.quadraticCurveTo(x + 2, SIZE - h * 0.5, x + 12, SIZE); g.fill(); }
      break;
    case 'Water':
      for (let k = 0; k < 4; k++) { const y = 40 + k * 22; g.beginPath(); for (let x = 0; x <= SIZE; x += 4) g.lineTo(x, y + Math.sin(x / 11 + k + rnd()) * 5); g.stroke(); }
      break;
    case 'Lightning':
      for (let k = 0; k < 2; k++) { let x = 20 + k * 60 + rnd() * 20, y = 10; g.beginPath(); g.moveTo(x, y); while (y < SIZE) { x += (rnd() - 0.5) * 28; y += 12 + rnd() * 10; g.lineTo(x, y); } g.lineWidth = 3; g.stroke(); }
      break;
    case 'Nature':
      for (let i = 0; i < 6; i++) { const x = 20 + rnd() * 88, y = 20 + rnd() * 88, a = rnd() * 6.28; g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.ellipse(0, 0, 14, 6, 0, 0, Math.PI * 2); g.fill(); g.restore(); }
      break;
    case 'Earth':
      for (let i = 0; i < 7; i++) { const x = rnd() * SIZE, y = 60 + rnd() * 60, s = 8 + rnd() * 14; g.beginPath(); g.moveTo(x - s, y + s * 0.4); g.lineTo(x - s * 0.4, y - s * 0.6); g.lineTo(x + s * 0.6, y - s * 0.5); g.lineTo(x + s, y + s * 0.5); g.closePath(); g.fill(); }
      break;
    case 'Wind':
      for (let k = 0; k < 3; k++) { const y = 34 + k * 28; g.beginPath(); g.moveTo(14, y); g.bezierCurveTo(50, y - 14, 80, y + 14, 104, y); g.arc(100, y - 8, 8, Math.PI / 2, -Math.PI, true); g.stroke(); }
      break;
    case 'Light':
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.cos(a - 0.08) * 90, c + Math.sin(a - 0.08) * 90); g.lineTo(c + Math.cos(a + 0.08) * 90, c + Math.sin(a + 0.08) * 90); g.fill(); }
      break;
    case 'Shadow': case 'Dark':
      g.beginPath(); g.arc(c, c, 42, 0, Math.PI * 2); g.arc(c + 16, c - 10, 36, 0, Math.PI * 2, true); g.fill();
      for (let i = 0; i < 10; i++) { g.beginPath(); g.arc(rnd() * SIZE, rnd() * SIZE, 1 + rnd() * 1.5, 0, Math.PI * 2); g.fill(); }
      break;
    case 'Gold':
      for (let i = 0; i < 6; i++) { const x = 20 + rnd() * 88, y = 20 + rnd() * 88; g.beginPath(); g.arc(x, y, 9, 0, Math.PI * 2); g.stroke(); g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.stroke(); }
      break;
    default:
      for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(i * 20, SIZE); g.lineTo(i * 20 + SIZE, 0); g.lineWidth = 1.5 + (i % 3); g.stroke(); }
  }
}

// the glyph: drawn in white-hot light with a glow in the element's colour and a dark outline
function glyph(g, kind, el, rnd, mighty) {
  const [hi, mid, , deep] = palette(el);
  const c = SIZE / 2;
  const paths = shapes(kind, rnd);
  const fillGrad = g.createLinearGradient(c - 30, c - 30, c + 30, c + 30);
  fillGrad.addColorStop(0, '#ffffff'); fillGrad.addColorStop(0.5, hi); fillGrad.addColorStop(1, mid);
  // the glow
  g.save();
  g.shadowColor = mid; g.shadowBlur = mighty ? 22 : 14;
  for (const p of paths) { if (p.line) { g.lineWidth = p.line + 2; g.strokeStyle = mid; g.lineCap = 'round'; g.lineJoin = 'round'; g.stroke(p.path); } else { g.fillStyle = mid; g.fill(p.path); } }
  g.restore();
  // the outline, then the body
  for (const p of paths) {
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (p.line) {
      g.lineWidth = p.line + 4; g.strokeStyle = deep; g.stroke(p.path);
      g.lineWidth = p.line; g.strokeStyle = fillGrad; g.stroke(p.path);
    } else {
      g.lineWidth = 4; g.strokeStyle = deep; g.stroke(p.path);
      g.fillStyle = fillGrad; g.fill(p.path);
    }
  }
  // a bright glint on the glyph
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath(); g.ellipse(c - 14, c - 18, 6, 2.2, -0.6, 0, Math.PI * 2); g.fill();
}
// each glyph as a list of filled paths and stroked lines ({ path, line: width })
function shapes(kind, rnd) {
  const c = SIZE / 2;
  const P = () => new Path2D();
  const out = [];
  const fill = (fn) => { const p = P(); fn(p); out.push({ path: p }); };
  const line = (w, fn) => { const p = P(); fn(p); out.push({ path: p, line: w }); };
  const tilt = (rnd() - 0.5) * 0.4;
  switch (kind) {
    case 'strike': // a blade cutting down to the right, with the arc of its cut
      line(5, (p) => { p.arc(c + 4, c + 6, 36, Math.PI * (1.05 + tilt), Math.PI * (1.65 + tilt)); });
      fill((p) => { p.moveTo(c - 26, c + 26); p.lineTo(c + 22, c - 22); p.lineTo(c + 30, c - 32); p.lineTo(c + 26, c - 18); p.lineTo(c - 22, c + 30); p.closePath(); });
      fill((p) => { p.moveTo(c - 34, c + 18); p.lineTo(c - 18, c + 34); p.lineTo(c - 14, c + 30); p.lineTo(c - 30, c + 14); p.closePath(); });
      fill((p) => { p.arc(c - 34, c + 34, 5, 0, Math.PI * 2); });
      break;
    case 'sweep': // three cuts round a ring
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + tilt; line(6, (p) => { p.arc(c, c, 34, a, a + 1.5); }); fill((p) => { const x = c + Math.cos(a + 1.5) * 34, y = c + Math.sin(a + 1.5) * 34, d = a + 1.5 + Math.PI / 2; p.moveTo(x + Math.cos(d) * 10, y + Math.sin(d) * 10); p.lineTo(x + Math.cos(d - 2.2) * 9, y + Math.sin(d - 2.2) * 9); p.lineTo(x + Math.cos(d + 2.2) * 9, y + Math.sin(d + 2.2) * 9); p.closePath(); }); }
      fill((p) => { p.arc(c, c, 9, 0, Math.PI * 2); });
      break;
    case 'bolt': // a shot flying up to the right with its trail
      for (let i = 0; i < 3; i++) line(4 - i, (p) => { p.moveTo(c - 40 + i * 6, c + 30 - i * 14); p.lineTo(c - 2, c - 2 - i * 4); });
      fill((p) => { p.arc(c + 12, c - 12, 15, 0, Math.PI * 2); });
      fill((p) => { p.moveTo(c + 22, c - 30); p.lineTo(c + 38, c - 38); p.lineTo(c + 30, c - 22); p.closePath(); });
      break;
    case 'beam': // a straight ray with a bright head
      fill((p) => { p.moveTo(c - 44, c + 36); p.lineTo(c + 34, c - 42); p.lineTo(c + 42, c - 34); p.lineTo(c - 36, c + 44); p.closePath(); });
      fill((p) => { p.arc(c - 36, c + 36, 13, 0, Math.PI * 2); });
      break;
    case 'dash': // three chevrons rushing right, speed lines behind
      for (let i = 0; i < 3; i++) fill((p) => { const x = c - 22 + i * 18; p.moveTo(x, c - 24); p.lineTo(x + 18, c); p.lineTo(x, c + 24); p.lineTo(x + 8, c); p.closePath(); });
      for (let i = 0; i < 3; i++) line(3, (p) => { p.moveTo(c - 46, c - 14 + i * 14); p.lineTo(c - 30, c - 14 + i * 14); });
      break;
    case 'heal': // a rising drop, sparks round it
      fill((p) => { p.moveTo(c, c - 38); p.bezierCurveTo(c + 6, c - 20, c + 26, c - 4, c + 26, c + 12); p.arc(c, c + 12, 26, 0, Math.PI); p.bezierCurveTo(c - 26, c - 4, c - 6, c - 20, c, c - 38); });
      for (const [x, y, s] of [[c - 36, c - 20, 7], [c + 34, c - 26, 6], [c + 36, c + 26, 5]]) fill((p) => { p.moveTo(x, y - s); p.lineTo(x + s * 0.3, y - s * 0.3); p.lineTo(x + s, y); p.lineTo(x + s * 0.3, y + s * 0.3); p.lineTo(x, y + s); p.lineTo(x - s * 0.3, y + s * 0.3); p.lineTo(x - s, y); p.lineTo(x - s * 0.3, y - s * 0.3); p.closePath(); });
      break;
    case 'guard': // a kite shield with a raised rim
      fill((p) => { p.moveTo(c, c - 38); p.quadraticCurveTo(c + 22, c - 30, c + 32, c - 32); p.quadraticCurveTo(c + 34, c + 14, c, c + 40); p.quadraticCurveTo(c - 34, c + 14, c - 32, c - 32); p.quadraticCurveTo(c - 22, c - 30, c, c - 38); });
      line(3, (p) => { p.moveTo(c, c - 26); p.quadraticCurveTo(c + 14, c - 20, c + 22, c - 22); p.quadraticCurveTo(c + 22, c + 8, c, c + 28); p.quadraticCurveTo(c - 22, c + 8, c - 22, c - 22); p.quadraticCurveTo(c - 14, c - 20, c, c - 26); });
      break;
    case 'rise': // rising blades: a war cry
      for (let i = -1; i <= 1; i++) fill((p) => { const x = c + i * 22, top = c - 34 + Math.abs(i) * 10; p.moveTo(x, top); p.lineTo(x + 7, top + 14); p.lineTo(x + 4, c + 30); p.lineTo(x - 4, c + 30); p.lineTo(x - 7, top + 14); p.closePath(); });
      line(4, (p) => { p.moveTo(c - 36, c + 36); p.lineTo(c + 36, c + 36); });
      break;
    case 'star': // an eight-pointed burst of magic
      fill((p) => { for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 - Math.PI / 2 + tilt, r = i % 2 ? 14 : i % 4 ? 30 : 40; p[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * r, c + Math.sin(a) * r); } p.closePath(); });
      break;
    case 'burst': // a blast: jagged points round a core
      fill((p) => { const n = 11; for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 + tilt, r = i % 2 ? 16 + rnd() * 6 : 32 + rnd() * 10; p[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * r, c + Math.sin(a) * r); } p.closePath(); });
      break;
    case 'nova': // a ring wave going out
      line(7, (p) => { p.arc(c, c, 36, 0, Math.PI * 2); });
      line(4, (p) => { p.arc(c, c, 22, 0, Math.PI * 2); });
      fill((p) => { p.arc(c, c, 9, 0, Math.PI * 2); });
      break;
    case 'chain': // a ring of chain, broken open
      for (let i = 0; i < 7; i++) { const a = (i / 8) * Math.PI * 2 + 0.4 + tilt; line(4, (p) => { p.ellipse(c + Math.cos(a) * 30, c + Math.sin(a) * 30, 9, 5, a + Math.PI / 2, 0, Math.PI * 2); }); }
      fill((p) => { p.arc(c, c, 10, 0, Math.PI * 2); });
      break;
    case 'thrust': // a long point driving straight up, with lines of speed
      fill((p) => { p.moveTo(c, c - 44); p.lineTo(c + 8, c - 24); p.lineTo(c + 4, c + 26); p.lineTo(c - 4, c + 26); p.lineTo(c - 8, c - 24); p.closePath(); });
      fill((p) => { p.rect(c - 16, c + 24, 32, 6); });
      for (const x of [-26, 26]) line(3, (p) => { p.moveTo(c + x, c - 20); p.lineTo(c + x, c + 22); });
      break;
    case 'smash': // a hammer head coming down onto cracked ground
      fill((p) => { p.rect(c - 26, c - 38, 40, 24); });
      fill((p) => { p.rect(c - 2, c - 16, 7, 34); });
      line(4, (p) => { p.moveTo(c - 40, c + 30); p.lineTo(c - 18, c + 22); p.lineTo(c - 6, c + 34); p.lineTo(c + 12, c + 24); p.lineTo(c + 40, c + 32); });
      for (const a of [-2.5, -1.9, -0.6]) line(3, (p) => { p.moveTo(c - 6 + Math.cos(a) * 30, c - 26 + Math.sin(a) * 18); p.lineTo(c - 6 + Math.cos(a) * 42, c - 26 + Math.sin(a) * 26); });
      break;
    case 'twin': // two blades crossed
      for (const sd of [-1, 1]) fill((p) => { p.moveTo(c - sd * 30, c + 30); p.lineTo(c + sd * 26, c - 26); p.lineTo(c + sd * 32, c - 34); p.lineTo(c + sd * 22, c - 30); p.lineTo(c - sd * 34, c + 26); p.closePath(); });
      for (const sd of [-1, 1]) fill((p) => { p.arc(c - sd * 34, c + 32, 5, 0, Math.PI * 2); });
      break;
    case 'bash': // a blow landing: a rounded ram head and impact lines
      fill((p) => { p.moveTo(c - 34, c - 10); p.lineTo(c + 2, c - 18); p.quadraticCurveTo(c + 16, c, c + 2, c + 18); p.lineTo(c - 34, c + 10); p.closePath(); });
      for (const a of [-0.7, 0, 0.7]) line(4, (p) => { p.moveTo(c + 14 + Math.cos(a) * 8, c + Math.sin(a) * 18); p.lineTo(c + 22 + Math.cos(a) * 20, c + Math.sin(a) * 32); });
      break;
    case 'axe': // an axe head biting
      fill((p) => { p.moveTo(c - 6, c - 22); p.quadraticCurveTo(c + 30, c - 40, c + 38, c - 8); p.quadraticCurveTo(c + 36, c + 18, c + 8, c + 22); p.quadraticCurveTo(c + 10, c, c - 6, c - 4); p.closePath(); });
      fill((p) => { p.moveTo(c - 4, c - 30); p.lineTo(c + 2, c - 28); p.lineTo(c - 26, c + 40); p.lineTo(c - 32, c + 38); p.closePath(); });
      break;
    case 'arrow': // an arrow in flight with its fletching
      line(4, (p) => { p.moveTo(c - 36, c + 36); p.lineTo(c + 26, c - 26); });
      fill((p) => { p.moveTo(c + 38, c - 38); p.lineTo(c + 16, c - 30); p.lineTo(c + 30, c - 16); p.closePath(); });
      for (const o of [0, 9]) fill((p) => { p.moveTo(c - 30 + o, c + 30 - o); p.lineTo(c - 40 + o, c + 22 - o); p.lineTo(c - 36 + o, c + 36 - o); p.lineTo(c - 22 + o, c + 40 - o); p.closePath(); });
      break;
    case 'rock': // a thrown rock with a dust trail
      fill((p) => { p.moveTo(c + 2, c - 24); p.lineTo(c + 26, c - 16); p.lineTo(c + 30, c + 8); p.lineTo(c + 10, c + 22); p.lineTo(c - 14, c + 12); p.lineTo(c - 12, c - 12); p.closePath(); });
      for (let i = 0; i < 3; i++) fill((p) => { p.arc(c - 26 - i * 8, c + 20 + i * 6, 5 - i, 0, Math.PI * 2); });
      break;
    case 'coin': // a stack of coins with a shine
      for (let i = 0; i < 3; i++) fill((p) => { p.ellipse(c - 6, c + 22 - i * 10, 26, 9, 0, 0, Math.PI * 2); });
      fill((p) => { p.arc(c + 16, c - 14, 20, 0, Math.PI * 2); });
      line(3, (p) => { p.arc(c + 16, c - 14, 12, 0, Math.PI * 2); });
      break;
    case 'blade': // a thrown blade spinning, with arcs of its spin
      fill((p) => { p.moveTo(c + 30, c - 30); p.lineTo(c + 4, c - 10); p.lineTo(c - 14, c + 14); p.lineTo(c - 8, c + 8); p.lineTo(c + 10, c - 4); p.closePath(); });
      for (let i = 0; i < 3; i++) line(3, (p) => { p.arc(c, c, 18 + i * 9, 2.2, 3.4); });
      break;
    case 'cyclone': // a spiral of wind
      line(5, (p) => { for (let i = 0; i <= 60; i++) { const a = i / 60 * Math.PI * 5, r = 4 + i * 0.62; p[i ? 'lineTo' : 'moveTo'](c + Math.cos(a) * r, c + Math.sin(a) * r * 0.8); } });
      break;
    case 'crack': // the ground breaking open in a ring
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + tilt; line(4, (p) => { p.moveTo(c + Math.cos(a) * 8, c + Math.sin(a) * 8); p.lineTo(c + Math.cos(a + 0.3) * 22, c + Math.sin(a + 0.3) * 22); p.lineTo(c + Math.cos(a - 0.1) * 40, c + Math.sin(a - 0.1) * 40); }); }
      fill((p) => { p.arc(c, c, 10, 0, Math.PI * 2); });
      break;
    case 'dive': // falling from above onto a mark
      fill((p) => { p.moveTo(c, c + 30); p.lineTo(c + 18, c + 4); p.lineTo(c + 7, c + 4); p.lineTo(c + 7, c - 36); p.lineTo(c - 7, c - 36); p.lineTo(c - 7, c + 4); p.lineTo(c - 18, c + 4); p.closePath(); });
      line(4, (p) => { p.ellipse(c, c + 36, 30, 6, 0, 0, Math.PI * 2); });
      break;
    case 'swerve': // a curving arrow round an obstacle
      line(6, (p) => { p.moveTo(c - 36, c + 26); p.bezierCurveTo(c - 20, c - 40, c + 20, c + 40, c + 30, c - 22); });
      fill((p) => { p.moveTo(c + 40, c - 36); p.lineTo(c + 18, c - 26); p.lineTo(c + 38, c - 12); p.closePath(); });
      break;
    case 'cell': // an energy cell glowing full (a Construct's meal)
      fill((p) => { p.rect(c - 18, c - 30, 36, 60); });
      fill((p) => { p.rect(c - 8, c - 38, 16, 8); });
      line(3, (p) => { p.moveTo(c - 10, c + 18); p.lineTo(c + 10, c + 18); p.moveTo(c - 10, c + 8); p.lineTo(c + 10, c + 8); p.moveTo(c - 10, c - 2); p.lineTo(c + 10, c - 2); });
      break;
    case 'calm': // three still rings, one inside another, and a rising spark
      for (const r of [14, 26, 38]) line(3, (p) => { p.ellipse(c, c + 14, r, r * 0.32, 0, 0, Math.PI * 2); });
      fill((p) => { p.moveTo(c, c - 38); p.lineTo(c + 7, c - 12); p.lineTo(c, c + 2); p.lineTo(c - 7, c - 12); p.closePath(); });
      break;
    case 'target': // rings closing in on a point
      for (const r of [10, 22, 34]) line(r === 34 ? 4 : 3, (p) => { p.arc(c, c, r, 0, Math.PI * 2); });
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; fill((p) => { p.moveTo(c + Math.cos(a) * 44, c + Math.sin(a) * 44); p.lineTo(c + Math.cos(a + 0.18) * 34, c + Math.sin(a + 0.18) * 34); p.lineTo(c + Math.cos(a - 0.18) * 34, c + Math.sin(a - 0.18) * 34); p.closePath(); }); }
      break;
    case 'net': // a net cast over a ring
      for (let i = -2; i <= 2; i++) line(3, (p) => { p.moveTo(c + i * 14 - 20, c - 36); p.lineTo(c + i * 14 + 20, c + 36); p.moveTo(c + i * 14 + 20, c - 36); p.lineTo(c + i * 14 - 20, c + 36); });
      line(5, (p) => { p.arc(c, c, 40, 0, Math.PI * 2); });
      break;
    case 'crystal': // a block of crystal holding still
      fill((p) => { p.moveTo(c, c - 40); p.lineTo(c + 24, c - 14); p.lineTo(c + 18, c + 30); p.lineTo(c - 18, c + 30); p.lineTo(c - 24, c - 14); p.closePath(); });
      line(2, (p) => { p.moveTo(c, c - 40); p.lineTo(c, c + 30); p.moveTo(c - 24, c - 14); p.lineTo(c, c + 2); p.lineTo(c + 24, c - 14); });
      break;
    default: // appraisal and anything new: a ring with a gem in it
      line(6, (p) => { p.arc(c, c, 30, 0, Math.PI * 2); });
      fill((p) => { p.moveTo(c, c - 16); p.lineTo(c + 14, c); p.lineTo(c, c + 16); p.lineTo(c - 14, c); p.closePath(); });
  }
  return out;
}
function badge(g, rank) {
  if (!rank) return;
  const [hi, mid, lo] = FRAMES[rank] || FRAMES.F;
  const w = 14 + rank.length * 9, x = SIZE - w - 6, y = SIZE - 26;
  roundRect(g, x, y, w, 20, 6);
  const grad = g.createLinearGradient(0, y, 0, y + 20);
  grad.addColorStop(0, hi); grad.addColorStop(1, mid);
  g.fillStyle = grad; g.fill();
  g.lineWidth = 1.5; g.strokeStyle = lo; g.stroke();
  g.font = '700 15px Cinzel, Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = lo; g.fillText(rank, x + w / 2, y + 11);
}

// A crest's picture as a data URL (null where there is no canvas): { glyph, el, rank, seed }.
// With `stone`, the crest is set into a Skill Stone: a cut, polished stone with the crest inlaid.
export function crestUrl({ glyph: kind = 'strike', el = 'Steel', rank = 'F', seed = '', stone = false }) {
  const key = `${kind}|${el}|${rank}|${seed}|${stone}`;
  if (cache.has(key)) return cache.get(key);
  let url = null;
  try {
    const cv = document.createElement('canvas');
    cv.width = cv.height = SIZE;
    const g = cv.getContext('2d');
    const rnd = rng(hash(key));
    if (stone) { setStone(g, el, rnd); g.save(); g.translate(SIZE * 0.2, SIZE * 0.2); g.scale(0.6, 0.6); }
    frame(g, rank);
    ground(g, el, rnd);
    glyph(g, kind, el, rnd, rank === 'S' || rank === 'SS' || rank === 'SSS');
    if (stone) g.restore();
    badge(g, rank);
    url = cv.toDataURL('image/png');
  } catch { url = null; }
  cache.set(key, url);
  return url;
}
// a cut stone, eight-sided, polished, glowing faintly in the element's colour at its edges
function setStone(g, el, rnd) {
  const [, mid] = palette(el), c = SIZE / 2;
  const pts = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8, r = 56 + (rnd() - 0.5) * 6; pts.push([c + Math.cos(a) * r, c + Math.sin(a) * r * 0.94]); }
  const outline = () => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); };
  g.save();
  g.shadowColor = mid; g.shadowBlur = 16;
  outline();
  const r = g.createLinearGradient(0, 0, SIZE, SIZE);
  r.addColorStop(0, '#9aa6b4'); r.addColorStop(0.5, '#4a5462'); r.addColorStop(1, '#1e242c');
  g.fillStyle = r; g.fill();
  g.restore();
  outline(); g.lineWidth = 2.5; g.strokeStyle = '#0e1216'; g.stroke();
  // the facets: lines from each corner towards the middle, lit from the top left
  for (const [x, y] of pts) { g.beginPath(); g.moveTo(x, y); g.lineTo(c + (x - c) * 0.62, c + (y - c) * 0.62); g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 1.5; g.stroke(); }
}
export const stoneCrestUrl = (s, id) => crestUrl({ glyph: skillGlyph(s), el: s?.el || 'Steel', rank: s?.rank || 'F', seed: id || s?.name, stone: true });
export const skillCrestUrl = (s, id = s?.id) => crestUrl({ glyph: skillGlyph(s), el: s?.el || s?.element || 'Steel', rank: s?.rank || 'F', seed: id || s?.name });
export const spellCrestUrl = (sp, rank, id = sp?.id) => crestUrl({ glyph: SPELL_GLYPH[sp?.kind] || 'bolt', el: sp?.element || 'Light', rank, seed: id || sp?.name });
// a Unique Skill (data/unique.mjs uniqueAbility), a Mythic weapon's power and a monster form's power
export const uniqueCrestUrl = (u) => crestUrl({ glyph: skillGlyph(u), el: u?.element || 'Light', rank: u?.rank || 'F', seed: `u|${u?.name}` });
export const mythicCrestUrl = (m) => crestUrl({ glyph: 'star', el: 'Gold', rank: 'SSS', seed: `m|${m?.name}` });
export const beastCrestUrl = (b) => crestUrl({ glyph: 'burst', el: b?.element || 'Shadow', rank: 'S', seed: `b|${b?.name}` });
// an <img> of the crest, or the old emoji where a crest can't be drawn
export function crestHtml(url, fallback = '', cls = 'crest') {
  return url ? `<img class="${cls}" src="${url}" alt="" draggable="false">` : fallback;
}
