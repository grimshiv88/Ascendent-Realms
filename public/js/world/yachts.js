// The luxury ships (rules in data/boats.mjs: Pearl Yacht, Sapphire Superyacht, Sovereign Gigayacht):
// modern motor yachts, built deck by deck so you can walk through every room of them.
//   - A white (or deep blue) hull with a sharp raked bow and a wide flat stern, a guest deck inside
//     the hull (cabins off a corridor, reached by a stair down from the salon), then decks stacked
//     one above another, each smaller than the one under it: glass all round, a roof that is the
//     open deck of the next, outside stairs up from deck to deck, and a sun deck with a radar arch.
//   - Every room is furnished for what it is: the salon, dining room, halal galley, prayer room
//     (prayer mats in rows and a qibla dial), majlis, library, gym, cabins, the
//     bridge with her helm. Nothing haram aboard: no bar, no casino, no club.
//   - What the sailing needs (boats.js): her floors (one above another: of the floors under you the
//     one nearest your height is yours), her stairs, and `blocks`, boxes of wall and furniture
//     [x0, x1, z0, z1, y0, y1] that stop you on their own deck only.
// Each ship is a group with her bow towards +z and her waterline at y = 0, like the other boats.
import * as THREE from 'three';
import { BOATS } from '../data/boats.mjs';
import { hullShape, plankingGeo, strakeGeo, part, box, spar } from './boats.js';

// heave (m), roll and pitch (radians) on the swell, and how quickly she gathers and loses way (1/s)
export const YACHT_SWELL = { pearl: [0.1, 0.018, 0.012], sapphire: [0.12, 0.012, 0.008], sovereign: [0.13, 0.008, 0.005] };
export const YACHT_WAY = { pearl: 0.5, sapphire: 0.34, sovereign: 0.26 };

// ---------- the plan of each ship ----------
// `main`: her main deck's height over the water; `lower`: the guest deck inside her hull (cabins
// both sides of a corridor down the middle, `stair` the s where the stair from the salon goes down);
// `levels`: the enclosed decks, bottom up: [s0, s1 along her (0 stern, 1 bow), inset (how much
// narrower than the deck under it, each side), rooms [[kind, s0, s1]]]. Above the last level is
// her open sun deck. `pads`: dragon landing pads [s, which level's floor (0 main)].
const H_LEVEL = 3.0; // floor to floor
const PLAN = {
  pearl: {
    main: 2.9, hullColor: 'white', stripe: 'navy', glass: '#3a5a72', name: 'PEARL',
    sheer: [[0, 3.05], [0.5, 3.12], [0.8, 3.4], [1, 4.4]], transom: 0.9, entry: 0.4, run: 0.08,
    lower: { y: 0.55, stair: 0.33, s1: 0.66, port: [['cabin', 0.33, 0.5], ['cabin', 0.5, 0.66]], star: [['cabin', 0.33, 0.5], ['cabin', 0.5, 0.66]] },
    levels: [
      [0.3, 0.66, 1.4, [['salon', 0.3, 0.48], ['dining', 0.48, 0.58], ['galley', 0.58, 0.66]]],
      [0.42, 0.64, 0.3, [['skylounge', 0.42, 0.53], ['bridge', 0.53, 0.64]]],
    ],
    aft: 'lounge', pads: [], tender: false,
  },
  sapphire: {
    main: 3.4, hullColor: 'navy', stripe: 'gold', glass: '#2f5a86', name: 'SAPPHIRE',
    sheer: [[0, 3.55], [0.5, 3.62], [0.8, 4.0], [1, 5.2]], transom: 0.88, entry: 0.36, run: 0.08,
    lower: { y: 0.65, stair: 0.3, s1: 0.72, port: [['cabin', 0.3, 0.44], ['cabin', 0.44, 0.58], ['cabin', 0.58, 0.72]], star: [['suite', 0.3, 0.49], ['cabin', 0.49, 0.61], ['cabin', 0.61, 0.72]] },
    levels: [
      [0.27, 0.71, 1.5, [['salon', 0.27, 0.39], ['dining', 0.39, 0.49], ['prayer', 0.49, 0.62], ['galley', 0.62, 0.71]]],
      [0.35, 0.68, 0.4, [['majlis', 0.35, 0.45], ['library', 0.45, 0.54], ['gym', 0.54, 0.61], ['bridge', 0.61, 0.68]]],
      [0.42, 0.62, 0.5, [['skylounge', 0.42, 0.62]]],
    ],
    aft: 'lounge', pads: [[0.8, 0]], tender: true,
  },
  sovereign: {
    main: 4.0, hullColor: 'white', stripe: 'gold', glass: '#355266', name: 'SOVEREIGN',
    sheer: [[0, 4.15], [0.5, 4.22], [0.8, 4.7], [1, 6.2]], transom: 0.9, entry: 0.34, run: 0.07,
    lower: { y: 0.75, stair: 0.25, s1: 0.73, port: [['cabin', 0.25, 0.37], ['cabin', 0.37, 0.49], ['cabin', 0.49, 0.61], ['cabin', 0.61, 0.73]], star: [['cabin', 0.25, 0.37], ['cabin', 0.37, 0.49], ['cabin', 0.49, 0.61], ['cabin', 0.61, 0.73]] },
    levels: [
      [0.22, 0.72, 1.6, [['majlis', 0.22, 0.34], ['banquet', 0.34, 0.47], ['galley', 0.47, 0.56], ['prayer', 0.56, 0.72]]],
      [0.28, 0.69, 0.5, [['suite', 0.28, 0.39], ['library', 0.39, 0.5], ['gym', 0.5, 0.57], ['infirmary', 0.57, 0.62], ['workshop', 0.62, 0.69]]],
      [0.36, 0.66, 0.5, [['observation', 0.36, 0.48], ['family', 0.48, 0.57], ['bridge', 0.57, 0.66]]],
      [0.44, 0.6, 0.6, [['skylounge', 0.44, 0.6]]],
    ],
    aft: 'pad', pads: [[0.81, 0], [0.11, 0]], tender: true,
  },
};

// ---------- materials ----------
let YM = null;
function canvasTex(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function mats() {
  if (YM) return YM;
  // teak: narrow boards with black caulking between them
  const teak = canvasTex(256, 256, (g) => {
    g.fillStyle = '#a87a4c'; g.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 16; r++) {
      const v = 150 + ((r * 37) % 7) * 8;
      g.fillStyle = `rgb(${v + 20},${v - 12},${v - 52})`; g.fillRect(0, r * 16, 256, 16);
      for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(60,30,10,${0.06 + (i % 3) * 0.03})`; g.fillRect((i * 61 + r * 23) % 256, r * 16 + 3 + (i % 4) * 3, 50 + (i * 13) % 70, 1); }
      g.fillStyle = '#1a1410'; g.fillRect(0, r * 16, 256, 2);
      g.fillRect((r * 89) % 256, r * 16, 2, 16);
    }
  });
  teak.repeat.set(0.5, 0.5);
  // prayer mats: rows of mats, each with a border and a plain arch at its head
  const mats = canvasTex(256, 256, (g) => {
    g.fillStyle = '#1f4a3a'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      const x = i * 128 + 10, y = j * 128 + 8, w = 108, h = 112;
      g.fillStyle = (i + j) % 2 ? '#7a1f26' : '#1f5a44'; g.fillRect(x, y, w, h);
      g.strokeStyle = '#d8b25a'; g.lineWidth = 4; g.strokeRect(x + 6, y + 6, w - 12, h - 12);
      // (a pointed arch at the head of each mat, towards her bow; the canvas's foot is forward on the deck)
      g.beginPath(); g.moveTo(x + 24, y + 44); g.lineTo(x + 24, y + 70); g.quadraticCurveTo(x + 26, y + 94, x + w / 2, y + 102); g.quadraticCurveTo(x + w - 26, y + 94, x + w - 24, y + 70); g.lineTo(x + w - 24, y + 44); g.stroke();
      g.fillStyle = 'rgba(216,178,90,0.5)'; for (let k = 0; k < 5; k++) g.fillRect(x + 20 + k * 16, y + 20, 8, 8);
    }
  });
  const carpet = (a, b) => canvasTex(128, 128, (g) => {
    g.fillStyle = a; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 700; i++) { g.fillStyle = i % 2 ? b : 'rgba(0,0,0,0.05)'; g.globalAlpha = 0.12; g.fillRect((i * 53) % 128, (i * 97) % 128, 2, 2); }
    g.globalAlpha = 1;
  });
  const books = canvasTex(256, 128, (g) => {
    g.fillStyle = '#3a2618'; g.fillRect(0, 0, 256, 128);
    const cols = ['#6e1e22', '#1e3f6e', '#2a5a3a', '#7a5a22', '#3a3a3a', '#5a2a5a', '#a07a3a'];
    for (let row = 0; row < 4; row++) {
      let x = 2;
      while (x < 252) { const w = 5 + ((x * 7 + row * 13) % 6); g.fillStyle = cols[(x + row * 3) % cols.length]; g.fillRect(x, row * 32 + 4, w - 1, 24 + ((x + row) % 4)); g.fillStyle = 'rgba(230,200,120,0.6)'; g.fillRect(x + 1, row * 32 + 10, w - 3, 1); x += w; }
      g.fillStyle = '#2a1a10'; g.fillRect(0, row * 32 + 29, 256, 3);
    }
  }, false);
  const std = (color, rough = 0.5, metal = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
  YM = {
    white: std('#f4f3ef', 0.22, 0.05, { side: THREE.DoubleSide }), navy: std('#10233f', 0.25, 0.15, { side: THREE.DoubleSide }),
    whiteHull: std('#f4f3ef', 0.2, 0.05, { side: THREE.DoubleSide }), navyHull: std('#132c52', 0.2, 0.2, { side: THREE.DoubleSide }),
    gold: std('#c9a24a', 0.3, 0.85), chrome: std('#d6dbe0', 0.15, 0.9), steel: std('#5a6168', 0.4, 0.7), black: std('#15181c', 0.35, 0.2),
    teak: std('#ffffff', 0.75, 0, { map: teak }), cream: std('#ece3d0', 0.85), wall: std('#e9e1d2', 0.8), wood: std('#5a3a24', 0.55), darkWood: std('#3a2416', 0.5),
    sofa: std('#d8ccb4', 0.9), sofaBlue: std('#2a4a72', 0.9), cushion: std('#8a2a2e', 0.9), cushionGold: std('#b8903a', 0.85), linen: std('#f6f2ea', 0.95),
    carpet: std('#ffffff', 0.95, 0, { map: carpet('#d9ceb8', '#8a7a5a') }), carpetBlue: std('#ffffff', 0.95, 0, { map: carpet('#2c4466', '#c9a24a') }), carpetRed: std('#ffffff', 0.95, 0, { map: carpet('#7a2a28', '#d8b25a') }),
    prayerMats: std('#ffffff', 0.95, 0, { map: mats }), books: std('#ffffff', 0.8, 0, { map: books }),
    marble: std('#efece6', 0.2, 0.05), screen: std('#0c1a26', 0.2, 0.3, { emissive: '#163a5a', emissiveIntensity: 0.6 }),
    light: std('#fff6e0', 0.5, 0, { emissive: '#ffe9b8', emissiveIntensity: 1.1 }), red: std('#c0302a', 0.4, 0, { emissive: '#c0302a', emissiveIntensity: 0.8 }), green: std('#2aa04a', 0.4, 0, { emissive: '#2aa04a', emissiveIntensity: 0.8 }),
    plant: std('#3e7a3a', 0.85), pot: std('#c8bca6', 0.6), water: std('#7ab8d8', 0.1, 0.2), pad: std('#3a4048', 0.7), padLine: std('#f2c24a', 0.5),
    rubber: std('#26292d', 0.9), canvas: std('#f1ede4', 0.95, 0, { side: THREE.DoubleSide }),
  };
  return YM;
}
// see-through glass of her own tint (cached by colour)
const GLASS = new Map();
function glassOf(color) {
  if (!GLASS.has(color)) GLASS.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
  return GLASS.get(color);
}

// ---------- building ----------
// a floor from s0 to s1 at height y, between x0 and x1 (clipped to her sides), boards fore and aft
function floorGeo(H, s0, s1, y, x0, x1, N = 10) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const s = s0 + (s1 - s0) * i / N, b = H.breadthAt(s, y), z = H.z(s);
    const a = Math.max(-b, x0), c = Math.min(b, x1);
    pos.push(a, y, z, Math.max(a, c), y, z);
    uv.push(z / 2.2, a / 2.2, z / 2.2, c / 2.2);
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// the narrowest her sides are between s0 and s1 at height y (a room's half-breadth)
function narrowest(H, s0, s1, y) { let b = Infinity; for (let i = 0; i <= 8; i++) b = Math.min(b, H.breadthAt(s0 + (s1 - s0) * i / 8, y)); return b; }

export function buildYacht(id, root, rig) {
  const B = BOATS[id], P = PLAN[id], M = mats(), glass = glassOf(P.glass);
  const H = hullShape({ len: B.len, beam: B.beam, draft: B.draft, sheer: P.sheer, transom: P.transom, entry: P.entry, run: P.run, fine: 1.25 });
  const blocks = [], floors = [], stairs = [];
  const block = (x0, x1, z0, z1, y0, y1) => blocks.push([Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), y0, y1]);
  // a solid thing standing on a floor: drawn, and in the way
  const thing = (mat, w, h, d, x, y, z) => { box(root, mat, w, h, d, x, y + h / 2, z); block(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y, y + Math.max(h, 0.5)); };
  const look = (mat, w, h, d, x, y, z) => box(root, mat, w, h, d, x, y + h / 2, z); // (drawn only: you walk over or past it)
  const Z = (s) => H.z(s);
  const main = P.main;

  // ----- her hull -----
  // her stem rakes forward as it rises (a modern bow), so every part near the bow is leaned forward
  const rakeZ = (y, z) => { const k = Math.max(0, (z - B.len * 0.3) / (B.len * 0.2)); return z + k * k * Math.max(0, y) * 0.5; };
  const raked = (geo) => {
    const a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) a.setZ(i, rakeZ(a.getY(i), a.getZ(i)));
    geo.computeVertexNormals();
    // (where her two sides meet at the stem, a point can have no faces of any size round it: point it forward)
    const n = geo.attributes.normal;
    for (let i = 0; i < n.count; i++) if (!(Math.abs(n.getX(i)) + Math.abs(n.getY(i)) + Math.abs(n.getZ(i)) > 0.5)) n.setXYZ(i, 0, 0, 1);
    return geo;
  };
  part(root, raked(plankingGeo(H, 0, 1, 48, 8)), P.hullColor === 'navy' ? M.navyHull : M.whiteHull).receiveShadow = false; // (smooth paint: no self-shadow speckle)
  part(root, raked(strakeGeo(H, 0.26, 0.09, 0.01, 0.95, 48)), P.stripe === 'navy' ? M.navy : M.gold);   // the boot stripe at her waterline
  part(root, raked(strakeGeo(H, 0.72, 0.035, 0.02, 0.96, 48)), P.hullColor === 'navy' ? M.gold : M.navy); // a pinstripe along her topsides
  part(root, raked(strakeGeo(H, 1, 0.07, 0, 0.995, 48)), M.white);                                         // her gunwale capping
  // a rail of chrome posts and wire all round her main deck
  for (const sd of [1, -1]) {
    let prev = null;
    for (let i = 0; i <= 28; i++) {
      const s = 0.02 + i * 0.034, x = sd * (H.breadthAt(s, main) - 0.12), y = Math.max(main, H.top(s)) + 1.0, z = rakeZ(main, Z(s));
      if (i % 2 === 0) spar(root, M.chrome, [x, Math.max(main, H.top(s)) - 0.05, z], [x, y, z], 0.025, 0.025, 6);
      if (prev) spar(root, M.chrome, prev, [x, y, z], 0.03, 0.03, 6);
      prev = [x, y, z];
    }
  }
  // the transom: a boarding platform at the waterline, steps up to her aft deck, her name in gold
  const tz = Z(0), tb = H.breadthAt(0.01, main) * 2;
  look(M.teak, tb * 0.94, 0.12, 1.6, 0, 0.4, tz - 0.75);
  const nameTex = canvasTex(512, 96, (g) => { g.fillStyle = '#c9a24a'; g.font = 'bold 64px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(P.name, 256, 50); }, false);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(tb * 0.55, tb * 0.1), new THREE.MeshStandardMaterial({ map: nameTex, transparent: true, roughness: 0.3, metalness: 0.6 }));
  plate.position.set(0, main * 0.62, tz - 0.03); plate.rotation.y = Math.PI; root.add(plate);
  // hull windows along her guest deck, and the anchors and bollards at her bow
  const L = P.lower;
  for (const sd of [1, -1]) for (let s = L.stair + 0.02; s < L.s1 - 0.02; s += 0.055) {
    const y = L.y + 1.2, x = sd * (H.breadthAt(s, y) + 0.01);
    box(root, glass, 0.04, 0.42, B.len * 0.035, x, y, Z(s));
  }
  for (const sd of [1, -1]) {
    const s = 0.9, x = sd * (H.breadthAt(s, main) + 0.02);
    box(root, M.chrome, 0.08, 0.5, 0.35, x, main - 0.45, Z(s));
    part(root, new THREE.CylinderGeometry(0.12, 0.14, 0.4, 8), M.chrome, sd * (H.breadthAt(0.82, main) - 0.6), main + 0.2, Z(0.82));
  }

  // ----- the guest deck inside her hull -----
  const ly = L.y, hole = { x: 0.6, z0: Z(L.stair), z1: Z(L.stair) + 3.4 }; // (the stairwell from the salon)
  part(root, floorGeo(H, L.stair - 0.01, L.s1, ly, -9, 9), M.carpet);
  floors.push([L.stair - 0.01, L.s1, ly, narrowest(H, L.stair, L.s1, ly + 0.6) - 0.35]);
  stairs.push({ x: 0, w: 1.1, s: L.stair, face: 1, y0: ly, y1: main, d0: 0.2, d1: 3.4 });
  for (let i = 0; i < 9; i++) look(M.teak, 1.1, 0.06, 0.38, 0, ly + (i + 0.6) * (main - ly) / 9.5, hole.z0 + 3.4 - (i + 0.8) * 3.4 / 9.6);
  // the ends of the corridor, and the walls of the rooms both sides of it
  const lyH = main - ly - 0.08;
  const wallAcross = (x0, x1, z, y, h, mat = M.wall, gap = null) => {
    // a wall straight across her from x0 to x1 at z, with a doorway at `gap` [xa, xb]
    const parts = gap ? [[x0, gap[0]], [gap[1], x1]] : [[x0, x1]];
    for (const [a, b] of parts) if (b - a > 0.05) { box(root, mat, b - a, h, 0.1, (a + b) / 2, y + h / 2, z); block(a, b, z - 0.05, z + 0.05, y, y + h); }
    if (gap) box(root, mat, gap[1] - gap[0], 0.35, 0.1, (gap[0] + gap[1]) / 2, y + h - 0.175, z); // (over the doorway)
  };
  const wallAlong = (x, z0, z1, y, h, mat = M.wall, gap = null) => {
    const parts = gap ? [[z0, gap[0]], [gap[1], z1]] : [[z0, z1]];
    for (const [a, b] of parts) if (b - a > 0.05) { box(root, mat, 0.1, h, b - a, x, y + h / 2, (a + b) / 2); block(x - 0.05, x + 0.05, a, b, y, y + h); }
    if (gap) box(root, mat, 0.1, 0.35, gap[1] - gap[0], x, y + h - 0.175, (gap[0] + gap[1]) / 2);
  };
  const lw = narrowest(H, L.stair, L.s1, ly + 0.6);
  wallAcross(-lw, lw, Z(L.s1), ly, lyH);
  wallAcross(-lw, lw, Z(L.stair) - 0.05, ly, lyH);
  for (const [side, rooms] of [[1, L.star], [-1, L.port]]) {
    for (const [kind, s0, s1] of rooms) {
      const z0 = Z(s0), z1 = Z(s1), out = narrowest(H, s0, s1, ly + 0.6) - 0.3;
      const door = [z0 + 0.5, z0 + 1.45];
      wallAlong(side * 0.6, z0, z1, ly, lyH, M.wall, door);
      wallAcross(side > 0 ? 0.6 : -out - 0.3, side > 0 ? out + 0.3 : -0.6, z1, ly, lyH);
      furnish(kind, { x0: side > 0 ? 0.65 : -out, x1: side > 0 ? out : -0.65, z0, z1, y: ly, side, door, cabin: true });
      look(M.light, Math.max(0.4, out - 1.2), 0.02, Math.max(0.4, z1 - z0 - 1.2), side * (0.6 + out) / 2, ly + lyH - 0.03, (z0 + z1) / 2);
    }
  }
  look(M.light, 0.5, 0.02, Z(L.s1) - Z(L.stair) - 4, 0, ly + lyH - 0.03, (Z(L.stair) + 3.6 + Z(L.s1)) / 2);

  // ----- her main deck: teak, with the stairwell to the guest deck left open -----
  const s0 = 0.006, s1 = 0.965, hs0 = (hole.z0 + B.len / 2) / B.len, hs1 = (hole.z1 + B.len / 2) / B.len;
  part(root, floorGeo(H, s0, hs0, main, -99, 99), M.teak);
  part(root, raked(floorGeo(H, hs1, s1, main, -99, 99, 16)), M.teak);
  for (const sd of [1, -1]) part(root, floorGeo(H, hs0, hs1, main, sd > 0 ? hole.x : -99, sd > 0 ? 99 : -hole.x, 4), M.teak);
  for (const sd of [1, -1]) { spar(root, M.chrome, [sd * 0.62, main + 0.95, hole.z0 + 0.6], [sd * 0.62, main + 0.95, hole.z1], 0.03, 0.03, 6); for (const z of [hole.z0 + 0.6, (hole.z0 + hole.z1) / 2, hole.z1]) spar(root, M.chrome, [sd * 0.62, main, z], [sd * 0.62, main + 0.95, z], 0.025, 0.025, 6); }
  spar(root, M.chrome, [-0.62, main + 0.95, hole.z1], [0.62, main + 0.95, hole.z1], 0.03, 0.03, 6);
  block(-0.66, 0.66, hole.z1 - 0.05, hole.z1 + 0.05, main, main + 1); // (the rails along the stairwell: in only from its head)
  for (const sd of [1, -1]) block(sd * 0.62 - 0.04, sd * 0.62 + 0.04, hole.z0 + 0.6, hole.z1, main, main + 1);
  floors.push([s0, s1, main]);

  // ----- the decks above, each one a glass house on the roof of the one under it -----
  let y = main, half = null, prev = null;
  const levels = P.levels.map(([a, b, inset, rooms], i) => {
    const w = (i === 0 ? narrowest(H, a, b, main) : prev.w) - inset;
    const lv = { a, b, w, y, rooms, i };
    prev = lv; y += H_LEVEL;
    return lv;
  });
  const wallH = H_LEVEL - 0.06;
  for (const lv of levels) {
    const { a, b, w } = lv, ly0 = lv.y, za = Z(a), zb = Z(b), top = ly0 + H_LEVEL;
    // her outside walls: a white band at the foot, tinted glass, a white band at the top
    const outside = (len, horiz, cx, cz, gap) => {
      const segs = gap ? [[-len / 2, gap[0]], [gap[1], len / 2]] : [[-len / 2, len / 2]];
      for (const [p, q] of segs) {
        const l = q - p, m = (p + q) / 2, px = horiz ? cx + m : cx, pz = horiz ? cz : cz + m, sx = horiz ? l : 0.12, sz = horiz ? 0.12 : l;
        box(root, M.white, sx, 0.9, sz, px, ly0 + 0.45, pz);
        box(root, glass, horiz ? l : 0.05, wallH - 1.25, horiz ? 0.05 : l, px, ly0 + 0.9 + (wallH - 1.25) / 2, pz);
        if (horiz) block(cx + p, cx + q, cz - 0.08, cz + 0.08, ly0, ly0 + wallH); else block(cx - 0.08, cx + 0.08, cz + p, cz + q, ly0, ly0 + wallH);
      }
      box(root, M.white, horiz ? len : 0.14, 0.36, horiz ? 0.14 : len, cx, ly0 + wallH - 0.18, cz);
    };
    for (const sd of [1, -1]) outside(zb - za, false, sd * w, (za + zb) / 2, null);
    outside(2 * w, true, 0, za, [-0.8, 0.8]);                                   // aft, with the glass doors
    outside(2 * w, true, 0, zb, lv.i === 0 ? [-0.8, 0.8] : null);                // forward (the main deck's opens onto her foredeck)
    // the roof: her next deck (teak on top), overhanging a little; lights in its underside
    box(root, M.white, 2 * w + 0.6, 0.2, zb - za + 0.6, 0, top - 0.13, (za + zb) / 2);
    look(M.teak, 2 * w + 0.4, 0.02, zb - za + 0.4, 0, top - 0.03, (za + zb) / 2);
    floors.push([a - 0.15 / B.len, b + 0.15 / B.len, top, w + 0.05]);
    // a glass rail round the roof's edge (open where the stair comes up)
    const rail = (x0, z0, x1, z1) => {
      const l = Math.hypot(x1 - x0, z1 - z0); if (l < 0.1) return;
      const g = box(root, glass, x0 === x1 ? 0.04 : l, 1, x0 === x1 ? l : 0.04, (x0 + x1) / 2, top + 0.5, (z0 + z1) / 2);
      g.castShadow = false;
      spar(root, M.chrome, [x0, top + 1.02, z0], [x1, top + 1.02, z1], 0.03, 0.03, 6);
    };
    // (the stair up to this roof comes up her starboard side, at its aft edge, clear of the doorway)
    const sx = Math.max(w - 0.75, Math.min(w - 0.1, 1.75));
    rail(-w - 0.2, za - 0.2, -w - 0.2, zb + 0.2); rail(w + 0.2, za - 0.2 + 3.6 * 0, w + 0.2, zb + 0.2);
    rail(-w - 0.2, za - 0.2, sx - 0.6, za - 0.2); rail(w + 0.2, za - 0.2, sx + 0.6, za - 0.2);
    rail(-w - 0.2, zb + 0.2, w + 0.2, zb + 0.2);
    // the stair up from the deck under it, outside on her starboard side
    const below = lv.y;
    stairs.push({ x: sx, w: 1.1, s: a, face: -1, y0: below, y1: top, d0: 0.15, d1: 3.5 });
    for (let k = 0; k < 10; k++) look(M.teak, 1.1, 0.06, 0.34, sx, below + (k + 0.6) * H_LEVEL / 10.5, za - 3.5 + (k + 0.6) * 3.4 / 10.5);
    spar(root, M.chrome, [sx + 0.6, below + 1, za - 3.5], [sx + 0.6, top + 1, za], 0.03, 0.03, 6);
    spar(root, M.chrome, [sx - 0.6, below + 1, za - 3.5], [sx - 0.6, top + 1, za], 0.03, 0.03, 6);
    // the walls between her rooms (a doorway in the middle of each), and the rooms themselves
    lv.rooms.forEach(([kind, r0, r1], j) => {
      const z0 = Z(r0), z1 = Z(r1);
      if (j > 0) wallAcross(-w, w, z0, ly0, wallH, M.wall, [-0.7, 0.7]);
      furnish(kind, { x0: -w + 0.1, x1: w - 0.1, z0: z0 + (j > 0 ? 0.06 : 0.1), z1: z1 - 0.1, y: ly0, side: 0 });
      look(M.light, 2 * w - 1.6, 0.02, Math.max(0.3, z1 - z0 - 1.2), 0, ly0 + wallH - 0.32, (z0 + z1) / 2);
    });
  }
  // ----- her sun deck on top, with a shade, loungers and her radar arch -----
  const T = levels[levels.length - 1], ty = T.y + H_LEVEL, tza = Z(T.a), tzb = Z(T.b);
  for (const sd of [1, -1]) for (const z of [tza + 1.2, (tza + tzb) / 2 - 0.8]) spar(root, M.chrome, [sd * (T.w - 0.4), ty, z], [sd * (T.w - 0.4), ty + 2.4, z], 0.04, 0.04, 6);
  box(root, M.canvas, 2 * T.w - 0.6, 0.06, (tzb - tza) / 2, 0, ty + 2.42, tza + (tzb - tza) / 4 + 0.2);
  // sun loungers in a row to port (her starboard side is the way up and down)
  for (let k = 0; k * 1.1 + 1.2 < T.w - 0.3; k++) thing(M.linen, 0.75, 0.38, 1.9, -(k * 1.1 + 1.2), ty, tza + 2.6);
  const archZ = tzb - 1.2;
  for (const sd of [1, -1]) spar(root, M.white, [sd * (T.w - 0.3), ty, archZ - 0.6], [sd * (T.w * 0.55), ty + 3.2, archZ], 0.16, 0.1, 8);
  box(root, M.white, T.w * 1.2, 0.3, 0.6, 0, ty + 3.2, archZ);
  part(root, new THREE.SphereGeometry(0.45, 12, 8), M.white, -T.w * 0.3, ty + 3.75, archZ);
  part(root, new THREE.SphereGeometry(0.35, 12, 8), M.white, T.w * 0.3, ty + 3.65, archZ);
  box(root, M.black, 1.8, 0.08, 0.2, 0, ty + 3.5, archZ); // (the radar's bar)
  spar(root, M.chrome, [0, ty + 3.35, archZ], [0, ty + 5.5, archZ], 0.03, 0.02, 5);
  for (const sd of [1, -1]) { block(sd * (T.w - 0.55), sd * (T.w - 0.05), archZ - 0.9, archZ + 0.3, ty, ty + 3); }
  // running lights on her top deck's wings: red to port, green to starboard
  box(root, M.green, 0.12, 0.12, 0.2, T.w + 0.15, T.y + 2.5, tzb - 0.3);
  box(root, M.red, 0.12, 0.12, 0.2, -T.w - 0.15, T.y + 2.5, tzb - 0.3);

  // ----- her open decks: the aft deck, the foredeck, dragon pads, her tender -----
  const L0 = levels[0], aftEnd = Z(L0.a) - 3.8; // (forward of this, by the starboard stair, is kept clear)
  if (P.aft === 'lounge') {
    // a table to port with chairs, a long sofa across the stern
    thing(M.wood, 1.0, 0.75, 2.2, -L0.w + 0.9, main, aftEnd + 1.0);
    for (const dz of [-0.7, 0, 0.7]) thing(M.sofa, 0.45, 0.85, 0.45, -L0.w + 0.1, main, aftEnd + 1.0 + dz);
    thing(M.sofa, 2 * L0.w - 1.5, 0.75, 0.8, -0.4, main, Z(0.06) + 0.6);
  }
  const pad = (s, fy, r) => {
    const z = Z(s);
    part(root, new THREE.CylinderGeometry(r, r, 0.05, 40), M.pad, 0, fy + 0.03, z);
    part(root, new THREE.TorusGeometry(r * 0.82, 0.08, 4, 40), M.padLine, 0, fy + 0.07, z).rotation.x = Math.PI / 2;
    part(root, new THREE.TorusGeometry(r * 0.35, 0.06, 4, 32), M.padLine, 0, fy + 0.07, z).rotation.x = Math.PI / 2;
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; box(root, M.light, 0.18, 0.06, 0.18, Math.sin(a) * r * 0.95, fy + 0.06, z + Math.cos(a) * r * 0.95); }
  };
  for (const [s, lvl] of P.pads) pad(s, lvl ? levels[lvl - 1].y + H_LEVEL : main, Math.min(H.breadthAt(s, main) - 0.6, B.len * 0.07));
  if (P.tender) {
    // her tender, a small launch on chocks on the roof aft of the second deck, port side
    const t0 = levels[0], t1 = levels[1], tz0 = Z(t0.a) + 0.6, tz1 = Z(t1.a) - 0.6, tl = Math.min(6.5, tz1 - tz0), tx = -t0.w + 1.4, ty0 = t0.y + H_LEVEL;
    if (tl > 3) {
      const g = new THREE.Group(); g.position.set(tx, ty0 + 0.45, (tz0 + tz1) / 2); root.add(g);
      box(g, M.white, 2.0, 0.7, tl, 0, 0, 0); box(g, M.navy, 2.02, 0.2, tl + 0.02, 0, -0.25, 0);
      box(g, M.teak, 1.7, 0.05, tl * 0.8, 0, 0.36, 0); box(g, M.white, 0.9, 0.8, 0.9, 0, 0.75, tl * 0.05);
      box(g, glassOf('#2a3a4a'), 0.9, 0.35, 0.05, 0, 1.2, tl * 0.05 + 0.46);
      block(tx - 1.1, tx + 1.1, (tz0 + tz1) / 2 - tl / 2 - 0.1, (tz0 + tz1) / 2 + tl / 2 + 0.1, ty0, ty0 + 1.6);
      spar(root, M.steel, [tx - 0.9, ty0, tz1 + 0.3], [tx - 0.9, ty0 + 3, tz1 + 0.3], 0.1, 0.08, 8);
      spar(root, M.steel, [tx - 0.9, ty0 + 3, tz1 + 0.3], [tx, ty0 + 3.2, (tz0 + tz1) / 2], 0.07, 0.06, 8);
    }
  }

  // her helm, on the bridge (or the sky lounge's front, on the Pearl's upper deck)
  const bridge = levels.find((lv) => lv.rooms.some(([k]) => k === 'bridge'));
  const [, , br1] = bridge.rooms.find(([k]) => k === 'bridge');
  const helm = [0, bridge.y, Z(br1) - 1.9];
  const wheel = new THREE.Group(); wheel.position.set(0, bridge.y + 1.15, Z(br1) - 1.35); wheel.rotation.x = -0.45; wheel.userData.moves = true;
  root.add(wheel);
  part(wheel, new THREE.TorusGeometry(0.28, 0.025, 6, 24), M.chrome);
  for (let i = 0; i < 3; i++) spar(wheel, M.chrome, [Math.cos(i * Math.PI / 3) * 0.28, Math.sin(i * Math.PI / 3) * 0.28, 0], [-Math.cos(i * Math.PI / 3) * 0.28, -Math.sin(i * Math.PI / 3) * 0.28, 0], 0.015, 0.015, 5);
  rig.wheel = wheel;

  root.userData.levels = levels.map((lv) => ({ a: lv.a, b: lv.b, w: lv.w, y: lv.y, rooms: lv.rooms }));
  root.userData.lower = L; // (for the pictures of her rooms: the website's ship pages)
  return { H, helm, board: main, cam: Math.round(B.len * 0.65), eye: Math.round(B.len * 0.14), deck: { floors, stairs, posts: [], blocks } };

  // ---------- each room, furnished for what it is ----------
  // R: { x0, x1, z0, z1, y } inside its walls; a room on a deck above has a doorway in the middle of
  // each end (keep |x| < 0.8 clear), a cabin its door at [door] along the corridor side.
  function furnish(kind, R) {
    const { x0, x1, z0, z1, y } = R, zl = z1 - z0, zm = (z0 + z1) / 2, wide = x1 - x0;
    const sideX = (sd, inset) => (sd > 0 ? x1 - inset : x0 + inset); // (along the port or starboard wall)
    const rug = (mat, w, d, x = (x0 + x1) / 2, z = zm) => look(mat, w, 0.02, d, x, y, z);
    const sofa = (sd, za, zb, mat = M.sofa) => {
      const x = sideX(sd, 0.45);
      thing(mat, 0.85, 0.45, zb - za, x, y, (za + zb) / 2);
      look(mat, 0.2, 0.45, zb - za, x + sd * 0.35, y + 0.45, (za + zb) / 2);
      for (let z = za + 0.35; z < zb - 0.2; z += 0.75) look(M.cushion, 0.12, 0.35, 0.35, x + sd * 0.2, y + 0.55, z);
    };
    const table = (x, z, w, d, h = 0.74, mat = M.darkWood) => thing(mat, w, h, d, x, y, z);
    const chair = (x, z, mat = M.sofa) => { thing(mat, 0.48, 0.47, 0.48, x, y, z); look(mat, 0.48, 0.5, 0.08, x, y + 0.47, z); };
    const plant = (x, z) => {
      thing(M.pot, 0.36, 0.42, 0.36, x, y, z);
      spar(root, M.wood, [x, y + 0.4, z], [x, y + 1.05, z], 0.025, 0.02, 5);
      for (const [dx, dy, dz, r] of [[0, 1.2, 0, 0.24], [0.14, 1.02, 0.06, 0.17], [-0.12, 1.08, -0.08, 0.18], [0.04, 0.92, -0.14, 0.15]]) part(root, new THREE.SphereGeometry(r, 9, 7), M.plant, x + dx, y + dy, z + dz);
    };
    const shelf = (sd, za, zb) => { const x = sideX(sd, 0.2); thing(M.books, 0.35, 2.0, zb - za, x, y, (za + zb) / 2); };
    const counter = (sd, za, zb, mat = M.marble) => { const x = sideX(sd, 0.33); thing(M.darkWood, 0.62, 0.86, zb - za, x, y, (za + zb) / 2); look(mat, 0.66, 0.04, zb - za, x, y + 0.86, (za + zb) / 2); };
    const bed = (x, z, w, l, along = true) => {
      thing(M.wood, along ? w : l, 0.45, along ? l : w, x, y, z);
      look(M.linen, (along ? w : l) - 0.06, 0.12, (along ? l : w) - 0.06, x, y + 0.45, z);
      look(M.cushionGold, along ? w * 0.8 : 0.3, 0.12, along ? 0.3 : w * 0.8, x + (along ? 0 : (l / 2 - 0.25) * Math.sign(-x || 1) * -1), y + 0.57, z + (along ? l / 2 - 0.25 : 0));
    };
    const qibla = (x, z, face) => {
      // a round dial on the wall with a gold needle that shows the way to pray (it turns as she turns)
      const d = part(root, new THREE.CylinderGeometry(0.28, 0.28, 0.04, 24), M.marble, x, y + 1.6, z);
      d.rotation.x = Math.PI / 2;
      box(root, M.gold, 0.05, 0.42, 0.05, x, y + 1.6, z + face * 0.03);
    };
    if (kind === 'salon' || kind === 'family') {
      rug(kind === 'family' ? M.carpetBlue : M.carpet, wide - 1.6, zl - 1.4);
      const za = z0 + 0.8, zb = z1 - 0.8;
      if (wide > 5) sofa(1, za, za + Math.min(3.2, zl * 0.45)); // (a narrow salon keeps its starboard side clear, past the stairwell)
      sofa(-1, za, za + Math.min(3.2, zl * 0.45));
      if (wide > 7) { table(x1 - 1.5, za + 1.4, 0.7, 1.4, 0.42, M.marble); table(x0 + 1.5, za + 1.4, 0.7, 1.4, 0.42, M.marble); }
      plant(x1 - 0.4, zb); plant(x0 + 0.4, zb);
      if (R.y === main && kind === 'salon' && id === 'pearl') { // the Pearl's prayer corner, forward to port
        look(M.prayerMats, 1.4, 0.02, 1.4, x0 + 1.1, y + 0.01, zb - 1.2);
        qibla(x0 + 0.05, zb - 1.2, 1);
      }
    } else if (kind === 'skylounge' || kind === 'observation') {
      rug(M.carpetBlue, wide - 1.6, zl - 1.2);
      for (let z = z0 + 1; z < z1 - 0.8; z += 1.5) for (const sd of [1, -1]) { chair(sideX(sd, 0.6), z, M.sofaBlue); if (wide > 4.5) table(sideX(sd, 1.4), z, 0.5, 0.5, 0.45, M.marble); }
      if (kind === 'observation') { for (const sd of [1, -1]) { look(M.chrome, 0.06, 1.2, 0.06, sideX(sd, 0.3), y, z1 - 0.4); } }
    } else if (kind === 'dining' || kind === 'banquet') {
      rug(M.carpetRed, wide - 1.6, zl - 1.0);
      const sides = wide > 6.5 ? [1, -1] : [-1], tl = zl - 1.6;
      for (const sd of sides) {
        if (wide < 5) {
          // a narrow room: the table along the wall, a cushioned bench against the wall, chairs on the inboard side
          const tx = sideX(sd, 0.75);
          table(tx, zm, 0.8, tl);
          look(M.sofa, 0.3, 0.45, tl, sideX(sd, 0.15), y, zm);
          for (let z = zm - tl / 2 + 0.4; z < zm + tl / 2 - 0.2; z += 0.75) chair(sideX(sd, 1.3), z);
          look(M.gold, 0.12, 0.3, 0.12, tx, y + 0.74, zm);
          continue;
        }
        const tx = sideX(sd, Math.min(1.7, wide / 4));
        table(tx, zm, 0.95, tl);
        for (let z = zm - tl / 2 + 0.4; z < zm + tl / 2 - 0.2; z += 0.75) { chair(tx - 0.7, z); chair(tx + 0.7, z); }
        look(M.gold, 0.12, 0.3, 0.12, tx, y + 0.74, zm);
      }
      if (sides.length === 1) shelf(1, z0 + 0.6, z0 + 2.2);
    } else if (kind === 'galley') {
      // the halal galley: counters both sides, a cooktop and ovens, a tall cold store
      counter(1, z0 + 0.3, z1 - 0.3); counter(-1, z0 + 0.3, z1 - 1.3);
      thing(M.chrome, 0.7, 2.0, 0.9, sideX(-1, 0.36), y, z1 - 0.75);
      look(M.black, 0.5, 0.02, Math.min(1.2, zl * 0.4), sideX(1, 0.33), y + 0.89, zm);
      look(M.steel, 0.55, 0.3, 0.55, sideX(-1, 0.33), y + 0.9, zm - 0.6);
    } else if (kind === 'prayer') {
      // the prayer room: rows of prayer mats, the qibla dial on the forward wall, a shelf of books,
      // and a rack for shoes by the door
      look(M.prayerMats, wide - 0.4, 0.02, zl - 1.4, (x0 + x1) / 2, y + 0.01, zm + 0.4);
      qibla(x0 + wide * 0.25, z1 - 0.08, -1);
      shelf(1, z0 + 0.3, z0 + Math.min(2.2, zl * 0.4));
      thing(M.wood, 0.4, 0.6, Math.min(1.6, zl * 0.3), sideX(-1, 0.25), y, z0 + 1.1);
    } else if (kind === 'cabin' || kind === 'suite') {
      // a cabin off the corridor: the bed's head against her side, a wardrobe, a night table
      const sd = R.side || 1, big = kind === 'suite', bw = big ? 1.9 : 1.5;
      const bx = sd > 0 ? x1 - 1.05 : x0 + 1.05, bz = Math.max(R.door ? R.door[1] + 0.2 : z0, z1 - (big ? 2.6 : 2.2));
      if (z1 - bz > 1.6) bed(bx, bz + (z1 - bz) / 2, Math.min(bw, wide - 1.0), Math.min(2.0, z1 - bz - 0.2));
      if (R.door) thing(M.wood, 0.6, 2.0, Math.min(1.0, R.door[0] - z0 - 0.1), sd > 0 ? x1 - 0.32 : x0 + 0.32, y, z0 + 0.1 + Math.min(1.0, R.door[0] - z0 - 0.1) / 2);
      look(M.carpet, wide - 0.2, 0.02, zl - 0.2, (x0 + x1) / 2, y, zm);
      if (big) table(sd > 0 ? x0 + 0.6 : x1 - 0.6, z1 - 0.6, 0.6, 0.8, 0.75);
    } else if (kind === 'majlis') {
      // the majlis: cushions all along both walls on a great carpet, low tables before them
      rug(M.carpetRed, wide - 0.6, zl - 0.6);
      for (const sd of [1, -1]) {
        thing(M.cushion, 0.75, 0.32, zl - 1.4, sideX(sd, 0.4), y, zm);
        look(M.cushionGold, 0.18, 0.5, zl - 1.4, sideX(sd, 0.1), y + 0.32, zm);
        for (let z = z0 + 1.4; z < z1 - 1; z += 2.2) table(sideX(sd, 1.4), z, 0.6, 0.9, 0.35, M.wood);
      }
    } else if (kind === 'library') {
      rug(M.carpetBlue, wide - 1.6, zl - 1.0);
      shelf(1, z0 + 0.3, z1 - 0.3); shelf(-1, z0 + 0.3, z1 - 0.3);
      for (const sd of [1, -1]) { chair(sideX(sd, 1.2), zm - 0.7, M.sofaBlue); chair(sideX(sd, 1.2), zm + 0.7, M.sofaBlue); table(sideX(sd, 1.25), zm, 0.6, 0.6, 0.5); }
    } else if (kind === 'gym') {
      look(M.rubber, wide - 0.4, 0.02, zl - 0.4, (x0 + x1) / 2, y, zm);
      thing(M.black, 0.8, 1.2, 1.9, sideX(1, 0.5), y, zm - 0.6);           // a running machine
      thing(M.steel, 0.5, 1.4, Math.min(1.8, zl - 2), sideX(-1, 0.3), y, zm); // the rack of weights
      thing(M.black, 0.4, 0.45, 1.3, sideX(1, 0.5), y, zm + 1.6);           // a bench
      look(glassOf('#c8d8e0'), 0.03, 1.6, zl - 1.2, sideX(-1, 0.02), y + 0.6, zm); // (a mirror on the wall)
    } else if (kind === 'bridge') {
      // the bridge: a console right across her front with screens, two helm chairs, a chart table
      thing(M.black, wide - 0.6, 0.95, 0.8, 0, y, z1 - 0.5);
      for (const x of [-wide * 0.3, 0, wide * 0.3]) look(M.screen, 0.9, 0.5, 0.05, x, y + 0.95, z1 - 0.75);
      for (const sd of [1, -1]) chair(sd * 1.2, z1 - 1.6, M.black);
      table(sideX(-1, 0.6), z0 + 0.9, 0.9, 1.1, 0.95, M.wood);
    } else if (kind === 'workshop') {
      counter(1, z0 + 0.4, z1 - 0.4, M.steel); thing(M.steel, 0.5, 0.8, 0.7, sideX(-1, 0.6), y, zm);
      look(M.wood, 0.05, 1.2, zl - 1.0, sideX(-1, 0.05), y + 1.1, zm);
    } else if (kind === 'infirmary') {
      bed(sideX(1, 0.6), zm, 0.9, Math.min(2.0, zl - 0.6)); thing(M.linen, 0.45, 1.8, Math.min(1.4, zl - 0.6), sideX(-1, 0.25), y, zm);
    }
  }
}
