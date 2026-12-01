// A cave's depths: chambers going ever deeper, joined by tunnels, dim without a torch.
// Ore veins to mine, monster nests, a boss in the last chamber guarding a chest, and the way out.
// False routes (see data/depths.mjs) look the same as the true way and end in rock. Hard caves add
// chasms to jump, traps in the floor and secret rooms behind cracked walls.
// A floor of the Tower of Ascent (data/ascent.mjs) is built here too: a maze of straight-walled
// passages with no ore or nests, and a Rising Gate that takes you up to the next floor.
import * as THREE from 'three';
import { setLayer } from './depthlayer.js';
import { mergeStill } from './merge.js';
import { GlowLight } from './lightpool.js';
import { caveLayout, THEMES, pickOre, pickVein, caveOres, strongCave, greatCave, GREAT, ORICHALCUM_CHANCE, CHASM_DEPTH, TRAPS } from '../data/depths.mjs';
import { ITEMS } from '../data/items.mjs';
import { WORLDS } from '../data/rifts.mjs';
import { dressWorld } from './riftworlds.js';

const STEP = 0.9;         // metres between points of the cave mesh
const CEILING = 6.5;      // how high the roof is above the floor
const ORE_COLOR = {
  copper_ore: '#d9782e', iron_ore: '#8a8f99', silver_ore: '#e6eef5', gold_ore: '#ffd04a', crystal_shard: '#7fd8ff',
  emerald: '#3aff7a', sapphire: '#3a6aff', ruby: '#ff2a4a', moonstone: '#e8e0ff', dragonite: '#ff5a1a',
  diamond: '#f4fbff', orichalcum: '#ff8a3a',
};

const bump = (x, z) => Math.sin(x * 0.9) * Math.cos(z * 0.7) * 0.18 + Math.sin(x * 0.23 + z * 0.31) * 0.25;
const wobble = (x, z) => (Math.sin(x * 0.5 + z * 0.2) + Math.cos(z * 0.45 - x * 0.15)) * 0.45;

export function buildDepths(cave) {
  const L = caveLayout(cave);
  const T = THEMES[cave.theme];
  // a Gate opens onto a world of its own (data/rifts.mjs WORLDS): its own colours and things standing
  // about, and an open world has a sky over it, with high cliffs round it instead of a roof
  const W = cave.world ? WORLDS[cave.world] : null;
  const cliff = W?.open ? 18 : 9;
  // a Great Cavern's halls are high and domed (and its bigger mesh a little coarser, to build as fast)
  const great = greatCave(cave);
  // (a tower floor's passages are wide and high, so the camera has room behind you)
  const step = great ? 1.4 : cave.tower ? 1.2 : STEP, ceiling = cave.tower ? 9 : great ? 8.5 : CEILING;
  const wavy = cave.tower ? 0.15 : 0.6; // (how far the walls wander in and out: a tower's are built, nearly straight)
  const lumpy = cave.tower ? 0.2 : 1, steep = cave.tower ? 8 : 2.5; // (and its floors are laid nearly level, its walls stand nearly upright)
  const roofAt = (s) => s.floor + ceiling + (great ? Math.max(0, -s.d - 4) * 0.35 : -Math.max(0, -s.d - 6) * 0.15);

  // How far (x, z) is from open floor (negative inside), and the floor height there.
  // In a tunnel the floor slopes evenly from one chamber's floor to the next.
  // `pit` is true over a chasm, whose floor is CHASM_DEPTH below `floor`
  function shape(x, z) {
    let d = Infinity, floor = 0, pit = false;
    for (const c of L.all) {
      const k = Math.hypot(x - c.x, z - c.z) - c.r;
      if (k < d) { d = k; floor = c.y; }
    }
    for (const t of L.tunnels) {
      const ax = t.b.x - t.a.x, az = t.b.z - t.a.z, len = Math.hypot(ax, az);
      const k = Math.max(0, Math.min(1, ((x - t.a.x) * ax + (z - t.a.z) * az) / (len * len)));
      const dd = Math.hypot(x - (t.a.x + ax * k), z - (t.a.z + az * k)) - t.w / 2;
      if (dd < d) {
        d = dd;
        const walk = Math.max(1, len - t.a.r - t.b.r);
        const s = Math.max(0, Math.min(1, (k * len - t.a.r) / walk));
        floor = t.a.y + (t.b.y - t.a.y) * s;
        pit = !!t.chasm && Math.abs((s - t.chasm.at) * walk) < t.chasm.w / 2;
      }
    }
    return { d: d + wobble(x, z) * wavy, floor, pit };
  }

  // The ground for everything that walks down here: open floor, or rock walls nothing can enter
  function sampleAt(x, z, out = {}) {
    const s = shape(x, z);
    const inside = s.d < 0;
    out.h = inside ? s.floor + bump(x, z) * lumpy - (s.pit ? CHASM_DEPTH : 0) : s.floor + Math.min(cliff, 0.5 + s.d * steep);
    out.water = inside ? -1e6 : out.h + 1; // walls count as deep water, so monsters turn back
    out.region = 'depths'; out.look = null; out.isle = null; out.forest = 0; out.wet = 0; out.lake = 0; out.coast = 0; out.ice = 0;
    return out;
  }

  const g = new THREE.Group();
  // ---------- the rock: floor and walls in one sheet, and the roof above ----------
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const c of L.all) { minX = Math.min(minX, c.x - c.r); maxX = Math.max(maxX, c.x + c.r); minZ = Math.min(minZ, c.z - c.r); maxZ = Math.max(maxZ, c.z + c.r); }
  minX -= 8; maxX += 8; minZ -= 8; maxZ += 8;
  const nx = Math.ceil((maxX - minX) / step) + 1, nz = Math.ceil((maxZ - minZ) / step) + 1;
  const floorPos = new Float32Array(nx * nz * 3), roofPos = new Float32Array(nx * nz * 3), cols = new Float32Array(nx * nz * 3);
  // a tower floor's ceiling has colours of its own: its design's stone, coffered with darker beams
  const roofCols = cave.tower ? new Float32Array(nx * nz * 3) : cols, roofCol = new THREE.Color(W?.roof || W?.wall || T.rock);
  const near = new Uint8Array(nx * nz);
  const base = new THREE.Color(W?.floor || T.rock), dark = new THREE.Color(W?.wall || T.rock).multiplyScalar(W ? 0.8 : 0.55), col = new THREE.Color();
  const tmp = {};
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const x = minX + i * step, z = minZ + j * step, v = j * nx + i;
      const s = shape(x, z);
      sampleAt(x, z, tmp);
      floorPos.set([x - minX, tmp.h, z - minZ], v * 3); // (kept close to the corner: see sheet below)
      roofPos.set([x - minX, roofAt(s) + wobble(x * 1.7, z * 1.3) * 0.8 * lumpy, z - minZ], v * 3);
      col.copy(dark).lerp(base, Math.min(1, Math.max(0, s.d + 1.5) / 3) * 0.7 + (bump(x * 3, z * 3) + 0.4) * 0.3);
      if (s.pit && s.d < 0) col.multiplyScalar(0.35); // (a chasm's depths are dark)
      else if (cave.tower) {
        // the design's paving on the floor, courses of stone up the walls, beams across the ceiling
        const tx = Math.floor(x / 3.6), tz = Math.floor(z / 3.6);
        if (s.d < -0.3) col.multiplyScalar(W.tile === 'stripes' ? (tx & 1 ? 0.55 : 1) : W.tile === 'slabs' ? ((tx >> 1) + (tz >> 1) & 1 ? 0.6 : 1) : (tx + tz & 1 ? 0.55 : 1));
        else if (s.d > 0.3) col.multiplyScalar(Math.floor((tmp.h - s.floor) / 1.3) & 1 ? 0.62 : 1);
        const beam = Math.abs(x / 4.8 - Math.round(x / 4.8)) < 0.13 || Math.abs(z / 4.8 - Math.round(z / 4.8)) < 0.13;
        const rc = beam ? 0.5 : 0.8;
        roofCols.set([roofCol.r * rc, roofCol.g * rc, roofCol.b * rc], v * 3);
      }
      cols.set([col.r, col.g, col.b], v * 3);
      near[v] = s.d < 5 ? 1 : 0;
    }
  }
  // The ground exactly as the sheet draws it (each square split along the same diagonal as below):
  // what you stand on and bump into. Shaped by `shape` alone, the rock between two of the sheet's
  // points (up to a step apart) was solid where the floor was drawn open, an unseen wall, and open
  // where the drawn slope rose, so you sank into the rock.
  function drawnAt(x, z) {
    const fx = (x - minX) / step, fz = (z - minZ) / step, i = Math.floor(fx), j = Math.floor(fz);
    if (i < 0 || j < 0 || i >= nx - 1 || j >= nz - 1) return sampleAt(x, z, tmp).h;
    const u = fx - i, w = fz - j, H = (a, b) => floorPos[((j + b) * nx + i + a) * 3 + 1];
    return u + w <= 1 ? H(0, 0) + (H(1, 0) - H(0, 0)) * u + (H(0, 1) - H(0, 0)) * w
      : H(1, 1) + (H(0, 1) - H(1, 1)) * (1 - u) + (H(1, 0) - H(1, 1)) * (1 - w);
  }
  // Open floor where a body of radius r can stand at (x, z): the drawn ground there and round its
  // edge no higher than a step above the floor of the chamber or tunnel (the rock's foot rises from
  // there), so the walls are solid exactly where they are drawn
  function openAt(x, z, r = 0) {
    const lim = shape(x, z).floor + 0.8;
    if (drawnAt(x, z) > lim) return false;
    if (r > 0) for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) if (drawnAt(x + dx, z + dz) > lim) return false;
    return true;
  }
  function drawnSample(x, z, out = {}) {
    sampleAt(x, z, out);
    out.h = drawnAt(x, z);
    return out;
  }
  const idx = [];
  for (let j = 0; j < nz - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      if (!(near[a] || near[b] || near[c] || near[d])) continue;
      idx.push(a, c, b, b, c, d);
    }
  }
  // The caves lie more than a million metres out (see data/depths.mjs), where a graphics card's
  // numbers only hold a position to the nearest 12 cm or so: points stored that far out make the
  // whole cave jump a little every time the camera moves (it shook as you walked). So the sheets
  // keep their points close to their own corner, and the mesh is moved out there instead.
  const sheet = (positions, side, colours = cols, lit = true) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // (a tower's ceiling is drawn in its own colours whatever the light: light from below hardly reached it, and it looked black)
    const m = new THREE.Mesh(geo, lit ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true, side }) : new THREE.MeshBasicMaterial({ vertexColors: true, side }));
    m.receiveShadow = true;
    m.position.set(minX, 0, minZ);
    return m;
  };
  g.add(sheet(floorPos, THREE.FrontSide));
  if (!W?.open) g.add(sheet(roofPos, THREE.BackSide, roofCols, !cave.tower));

  // ---------- glowing crystals here and there, so the dark has shape ----------
  const glow = cave.tower ? W.light : T.glow; // (a tower floor's crystals shine in its design's own light)
  const crystalMat = new THREE.MeshStandardMaterial({ color: glow, emissive: glow, emissiveIntensity: 1.4, roughness: 0.3 });
  const crystal = new THREE.OctahedronGeometry(0.35, 0);
  const rnd = L.rnd;
  const crystals = new THREE.Group(); // (merged into one mesh below: they never move)
  for (const c of W?.open ? [] : L.all) { // (none under an open sky)
    for (let i = 0; i < 3 + Math.floor(rnd() * 3); i++) {
      const a = rnd() * Math.PI * 2, r = c.r - 0.6;
      const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      const m = new THREE.Mesh(crystal, crystalMat);
      m.position.set(x - minX, sampleAt(x, z, tmp).h + 0.3, z - minZ); // (near the group's corner: see the sheets above)
      m.scale.set(1, 2 + rnd() * 2, 1);
      m.rotation.set((rnd() - 0.5) * 0.8, rnd() * 3, (rnd() - 0.5) * 0.8);
      crystals.add(m);
    }
  }
  crystals.position.set(minX, 0, minZ);
  mergeStill(crystals);
  g.add(crystals);

  // ---------- the way out: a shaft of daylight in the first chamber ----------
  // (on a tower's floor it is the way DOWN to the Lobby, and it shines red; the Rising Gate, the way up, is green)
  const outCol = cave.tower ? '#ff4a3a' : '#ffe6a0', outLight = cave.tower ? '#ff5040' : '#ffe8b0';
  const exit = { x: L.entry.x, z: L.entry.z };
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, ceiling, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: cave.tower ? outCol : '#fff2c8', transparent: true, opacity: cave.tower ? 0.2 : 0.1, side: THREE.DoubleSide, depthWrite: false }));
  shaft.position.set(exit.x, L.entry.y + ceiling / 2, exit.z);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 24), setLayer(new THREE.MeshBasicMaterial({ color: outCol, transparent: true, opacity: cave.tower ? 0.85 : 0.6 }), 2));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(exit.x, L.entry.y + 0.08, exit.z);
  const daylight = new GlowLight(outLight, 6, 10, 1.6);
  daylight.position.set(exit.x, L.entry.y + 4, exit.z);
  g.add(shaft, ring, daylight);
  // you arrive a few steps from the shaft, facing into the cave
  const toNext = L.chambers[1] ? Math.atan2(L.chambers[1].x - exit.x, L.chambers[1].z - exit.z) : 0;
  const start = { x: exit.x + Math.sin(toNext) * 5, z: exit.z + Math.cos(toNext) * 5, heading: toNext };

  // ---------- ore veins in the walls ----------
  const solid = [];
  const rock = new THREE.DodecahedronGeometry(0.75, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: T.rock, roughness: 0.95, flatShading: true });
  const veins = [];
  const speckMats = {}, speck = new THREE.OctahedronGeometry(0.13, 0).attributes.position.array;
  (cave.tower ? [] : L.all).forEach((c, ci) => { // (a tower's floors hold no ore)
    // a false route's chambers now and then hold a poor vein, so they look worth the walk
    // (a Great Cavern's big chambers hold twice as many)
    const n = c.false ? (rnd() < 0.3 ? 1 : 0) : (2 + Math.floor(rnd() * 3) + (c.boss ? 1 : 0)) * (great ? GREAT.veins : 1);
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, r = c.r - 1.1;
      const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      if (shape(x, z).d > -0.5) continue;
      // deeper chambers hold rarer ore (and only strong caves hold the rare ones at all)
      const deep = c.false ? 0 : ci / L.chambers.length;
      // the deepest chambers of a strong cave now and then hold orichalcum
      const ore = strongCave(cave) && deep >= 0.6 && Math.random() < ORICHALCUM_CHANCE ? 'orichalcum' : pickOre(caveOres(cave, deep), Math.random, deep);
      const size = pickVein(ore, Math.random, deep);
      const v = new THREE.Group();
      const body = new THREE.Mesh(rock, rockMat);
      body.scale.set(1.2, 0.9, 1.1);
      v.add(body);
      // its glinting specks of ore: one mesh (six little crystals), one material per ore
      speckMats[ore] ||= new THREE.MeshStandardMaterial({ color: ORE_COLOR[ore] || '#fff', emissive: ORE_COLOR[ore] || '#fff', emissiveIntensity: 0.9, roughness: 0.3 });
      const pts = [];
      for (let k = 0; k < 6; k++) {
        const u = rnd() * Math.PI * 2, w = rnd() * 1.2 - 0.2;
        const ox = Math.cos(u) * 0.75 * Math.cos(w), oy = Math.sin(w) * 0.6 + 0.1, oz = Math.sin(u) * 0.75 * Math.cos(w);
        for (let q = 0; q < speck.length; q += 3) pts.push(speck[q] + ox, speck[q + 1] + oy, speck[q + 2] + oz);
      }
      const specks = new THREE.BufferGeometry();
      specks.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      specks.computeVertexNormals();
      v.add(new THREE.Mesh(specks, speckMats[ore]));
      v.scale.setScalar(size.scale);
      v.position.set(x, sampleAt(x, z, tmp).h + 0.4 * size.scale, z);
      v.rotation.y = rnd() * 6;
      g.add(v);
      const e = { x, z, r: 0.85 * size.scale, kind: 'vein', ore, size, hits: size.hits, mesh: v, height: 1.5 * size.scale };
      veins.push(e); solid.push(e);
    }
  });

  // ---------- nests: monsters keep coming from them until they're broken ----------
  const nests = [];
  const nestMat = new THREE.MeshStandardMaterial({ color: '#3a2a1a', roughness: 1, flatShading: true });
  const eggMat = new THREE.MeshStandardMaterial({ color: '#d8c8a0', emissive: T.glow, emissiveIntensity: 0.25, roughness: 0.6 });
  L.chambers.forEach((c, ci) => {
    if (cave.tower || ci === 0 || c.boss || ci % 2 === 0) return;
    const a = rnd() * Math.PI * 2;
    const x = c.x + Math.cos(a) * c.r * 0.45, z = c.z + Math.sin(a) * c.r * 0.45;
    const n = new THREE.Group();
    const mound = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.45, 6, 12), nestMat);
    mound.rotation.x = -Math.PI / 2;
    n.add(mound);
    for (let k = 0; k < 4; k++) {
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), eggMat);
      egg.scale.y = 1.3;
      egg.position.set(Math.cos(k * 1.6) * 0.35, 0.3, Math.sin(k * 1.6) * 0.35);
      n.add(egg);
    }
    n.position.set(x, sampleAt(x, z, tmp).h + 0.1, z);
    g.add(n);
    const e = { x, z, r: 1.2, kind: 'nest', hp: 0, maxHp: 0, mesh: n, timer: 6, height: 1, chamber: c };
    nests.push(e); solid.push(e);
  });

  // ---------- chests: the boss's, at the back of the last chamber, and one in each secret room ----------
  const wood = new THREE.MeshStandardMaterial({ color: '#6a4424', roughness: 0.8 });
  const iron = new THREE.MeshStandardMaterial({ color: '#c9a64a', metalness: 0.8, roughness: 0.35 });
  function makeChest(x, z, facing) {
    const chestG = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 0.8), wood);
    box.position.y = 0.35;
    const lid = new THREE.Group();
    const lidMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.3, 12, 1, false, 0, Math.PI), wood);
    lidMesh.rotation.z = Math.PI / 2;
    lid.add(lidMesh);
    lid.position.set(0, 0.7, 0);
    for (const s of [-0.5, 0.5]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.84), iron); band.position.set(s, 0.36, 0); chestG.add(band); }
    const glow = new GlowLight('#ffd76a', 0, 6, 1.5);
    glow.position.y = 1.2;
    chestG.add(box, lid, glow);
    chestG.position.set(x, sampleAt(x, z, tmp).h, z);
    chestG.rotation.y = facing;
    g.add(chestG);
    return { x, z, r: 0.9, kind: 'chest', open: false, unlocked: false, lid, glow, height: 1.2 };
  }
  // (a tower's floor: the room its Rising Gate is in, and a chest only in a Floor Boss's hall)
  const last = L.gate || L.chambers[L.chambers.length - 1];
  const prev = L.gate ? L.gate.links[0] : L.chambers[L.chambers.length - 2] || L.entry;
  const back = Math.atan2(last.x - prev.x, last.z - prev.z);
  const chest = cave.tower && !last.boss ? null : makeChest(last.x + Math.sin(back) * (last.r - 3), last.z + Math.cos(back) * (last.r - 3), back + Math.PI);
  const lockGlow = chest?.glow, lid = chest?.lid;
  if (chest) solid.push(chest);

  // ---------- the Rising Gate of a tower's floor: a ring of light that takes you up to the next ----------
  // (green, the colour of the way up; grey and dark while it is sealed, on a Floor Boss's floor, until the boss falls.
  // Red is kept for the way down, so a sealed gate is never red)
  let gate = null;
  if (cave.tower) {
    const x = last.x + (last.boss ? Math.sin(back) * 5 : 0), z = last.z + (last.boss ? Math.cos(back) * 5 : 0), y = sampleAt(x, z, tmp).h;
    const ringMat = setLayer(new THREE.MeshBasicMaterial({ color: '#38f060', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }), 2);
    const gateRing = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.7, 32), ringMat);
    gateRing.rotation.x = -Math.PI / 2;
    gateRing.position.set(x, y + 0.1, z);
    const beamMat = new THREE.MeshBasicMaterial({ color: '#14c83c', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const gateBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, ceiling - 0.5, 20, 1, true), beamMat);
    gateBeam.position.set(x, y + (ceiling - 0.5) / 2, z);
    const glow = new GlowLight('#50ff78', 30, 18, 1.5);
    glow.position.set(x, y + 3, z);
    g.add(gateRing, gateBeam, glow);
    gate = {
      x, z, r: 1.3, open: true,
      set(open) { gate.open = open; ringMat.color.set(open ? '#38f060' : '#8a8f98'); ringMat.opacity = open ? 0.85 : 0.45; gateBeam.visible = open; glow.color.set(open ? '#50ff78' : '#6a707a'); },
      pulse(t) { beamMat.opacity = 0.26 + Math.sin(t * 3) * 0.08; },
    };
  }
  const secretChests = L.secrets.map((c) => {
    const e = makeChest(c.x, c.z, Math.atan2(c.from.x - c.x, c.from.z - c.z));
    Object.assign(e, { secret: true, unlocked: true });
    e.glow.intensity = 1.5;
    solid.push(e);
    return e;
  });

  // a tower floor's chests, at the back of some dead ends (world.js: some are traps that bite)
  const floorChests = (L.chests || []).map((c) => {
    const out = Math.atan2(c.x - c.links[0].x, c.z - c.links[0].z);
    const e = makeChest(c.x + Math.sin(out) * (c.r - 1.6), c.z + Math.cos(out) * (c.r - 1.6), out + Math.PI);
    Object.assign(e, { floor: true, unlocked: true });
    e.glow.intensity = 1.5;
    solid.push(e);
    return e;
  });

  // ---------- cracked walls: the secret rooms are walled off where their tunnel leaves the chamber ----------
  const cracks = [];
  const crackMat = new THREE.MeshStandardMaterial({ color: T.rock, roughness: 1, flatShading: true });
  const seamMat = new THREE.MeshBasicMaterial({ color: '#0a0806' });
  for (const t of L.tunnels) {
    if (!t.secret) continue;
    const dx = t.b.x - t.a.x, dz = t.b.z - t.a.z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l;
    const x = t.a.x + ux * (t.a.r + 1.2), z = t.a.z + uz * (t.a.r + 1.2), y = sampleAt(x, z, tmp).h;
    const wall = new THREE.Group();
    const slab = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), crackMat);
    slab.scale.set(1.2, 3.8, 3);
    wall.add(slab);
    // the cracks that give it away, if you look closely
    for (let k = 0; k < 5; k++) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.9 + rnd() * 1.2, 0.05), seamMat);
      seam.position.set(-1.08, 1.2 + rnd() * 2.2 - 1, (rnd() - 0.5) * 2.4);
      seam.rotation.x = (rnd() - 0.5) * 1.4;
      wall.add(seam);
    }
    wall.position.set(x, y + 1.6, z);
    wall.rotation.y = Math.atan2(-uz, ux); // (its cracked face toward the chamber)
    g.add(wall);
    const crack = { hits: 6, parts: [], mesh: wall, hinted: false, x, z, ux, uz };
    for (const side of [-1.4, 0, 1.4]) {
      const e = { x: x - uz * side, z: z + ux * side, r: 1.15, kind: 'crack', crack, mesh: wall, height: 9 };
      crack.parts.push(e); solid.push(e);
    }
    cracks.push(crack);
  }

  // ---------- traps: a plate in the floor (look closely, or jump it) sets off spikes, darts or rocks ----------
  const traps = [];
  const plateMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(T.rock).multiplyScalar(1.25), roughness: 0.9, flatShading: true });
  const steel = new THREE.MeshStandardMaterial({ color: '#9aa0a8', metalness: 0.7, roughness: 0.4 });
  const plateSeamMat = new THREE.LineBasicMaterial({ color: new THREE.Color(W?.floor || T.rock).multiplyScalar(0.62), transparent: true, opacity: 0.55 });
  const holeMat = new THREE.MeshBasicMaterial({ color: '#050404' }), arrowGeo = new THREE.CylinderGeometry(0.03, 0.03, 1, 5), headGeo = new THREE.ConeGeometry(0.07, 0.2, 5);
  const boulderGeo = new THREE.DodecahedronGeometry(0.7, 0);
  const flameGeo = new THREE.ConeGeometry(0.22, 1.8, 6), bladeGeo = new THREE.BoxGeometry(3.4, 0.06, 0.22);
  const flameMat = new THREE.MeshBasicMaterial({ color: '#ff9a3a', transparent: true, opacity: 0.85 });
  for (const tr of L.traps) {
    let x = tr.x, z = tr.z, across = 0;
    if (tr.tunnel) {
      const t = tr.tunnel, dx = t.b.x - t.a.x, dz = t.b.z - t.a.z, l = Math.hypot(dx, dz);
      const u = t.a.r + (l - t.a.r - t.b.r) * tr.s;
      const off = (tr.side || 0) * (t.w / 2 - 1.2); // (to one side of a wide passage)
      x = t.a.x + (dx / l) * u + (dz / l) * off; z = t.a.z + (dz / l) * u - (dx / l) * off; across = Math.atan2(dx, dz);
    }
    if (shape(x, z).d > -1) continue;
    const y = sampleAt(x, z, tmp).h;
    const trap = new THREE.Group();
    trap.position.set(x, y, z);
    trap.rotation.y = across;
    if (cave.tower) {
      // in the tower nothing stands out of the floor: only a faint seam round the plate, lying to
      // the lie of the ground, for a careful eye to catch
      const pts = [];
      for (let k = 0; k < 16; k++) {
        const e = k >> 2, u = (k & 3) / 4 * 1.5 - 0.75;
        const lx = e === 0 ? u : e === 1 ? 0.75 : e === 2 ? -u : -0.75, lz = e === 0 ? -0.75 : e === 1 ? u : e === 2 ? 0.75 : -u;
        const wx = lx * Math.cos(across) + lz * Math.sin(across), wz = -lx * Math.sin(across) + lz * Math.cos(across);
        pts.push(new THREE.Vector3(wx, sampleAt(x + wx, z + wz, tmp).h - y + 0.04, wz));
      }
      const seam = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), plateSeamMat);
      seam.position.set(x, y, z);
      g.add(seam);
    } else {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 1.6), plateMat);
      plate.position.y = 0.02;
      trap.add(plate);
    }
    const moving = new THREE.Group();
    trap.add(moving);
    if (tr.kind === 'spikes') {
      for (let i = 0; i < 9; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.9, 5), steel); sp.position.set((i % 3 - 1) * 0.45, 0.45, (Math.floor(i / 3) - 1) * 0.45); moving.add(sp); }
      moving.position.y = -1.2;
    } else if (tr.kind === 'rocks') {
      for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(boulderGeo, crackMat); b.position.set((i - 1) * 0.6, 0, (i % 2) * 0.4 - 0.2); b.scale.setScalar(0.7 + i * 0.15); moving.add(b); }
      moving.visible = false;
    } else if (tr.kind === 'flame') {
      // jets of fire from holes in the plate
      for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(flameGeo, flameMat); f.position.set(i === 4 ? 0 : (i % 2 - 0.5) * 0.9, 0.9, i === 4 ? 0 : (Math.floor(i / 2) - 0.5) * 0.9); moving.add(f); }
      moving.visible = false;
    } else if (tr.kind === 'blades') {
      // two long blades that swing out across the passage and round
      for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(bladeGeo, steel); b.position.y = 0.7 + i * 0.6; b.rotation.y = i * Math.PI / 2; moving.add(b); }
      moving.visible = false;
    } else if (tr.kind === 'arrows') {
      // a volley of arrows from slits in the wall, across the passage
      for (let i = 0; i < 6; i++) {
        const a = new THREE.Group(), shaftM = new THREE.Mesh(arrowGeo, crackMat), head = new THREE.Mesh(headGeo, steel);
        head.position.y = 0.6;
        a.add(shaftM, head);
        a.rotation.z = -Math.PI / 2;
        a.position.set(-(i % 3) * 0.5, 0.6 + (i % 2) * 0.55 + (i > 2 ? 0.25 : 0), (i - 2.5) * 0.3);
        moving.add(a);
      }
      moving.visible = false;
    } else if (tr.kind === 'collapse') {
      // the slabs drop away: a black hole in the floor, and broken stone falling into it
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.95, 10), holeMat);
      hole.rotation.x = -Math.PI / 2;
      hole.position.y = 0.06;
      moving.add(hole);
      for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(boulderGeo, crackMat); b.scale.setScalar(0.22 + (i % 3) * 0.06); b.position.set(Math.cos(i * 1.26) * 0.75, 0.2, Math.sin(i * 1.26) * 0.75); b.userData.bit = i; moving.add(b); }
      moving.visible = false;
    } else {
      for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.5, 4), steel); d.rotation.z = Math.PI / 2; d.position.set(0, 0.8 + (i % 2) * 0.5, (i - 1.5) * 0.35); moving.add(d); }
      moving.visible = false;
    }
    g.add(trap);
    traps.push({ x, z, r: 0.85, kind: tr.kind, ...TRAPS[tr.kind], moving, fired: -99, y });
  }

  if (W) {
    const avoid = [...solid, { x: exit.x, z: exit.z, r: 3 }, { x: start.x, z: start.z, r: 2 }, ...traps.map((t) => ({ x: t.x, z: t.z, r: 1.2 }))];
    // (a maze's small rooms are its crossings: only torches at their walls, nothing in the way)
    if (cave.tower) { for (const c of L.chambers) if (!c.boss) avoid.push({ x: c.x, z: c.z, r: c.r - 1.6 }); avoid.push({ x: gate.x, z: gate.z, r: 3 }); }
    const dressed = dressWorld(W, cave, L, shape, (x, z) => sampleAt(x, z, tmp).h, avoid);
    g.add(dressed.group);
    solid.push(...dressed.solid);
  }

  return {
    cave, layout: L, theme: T, world: W, group: g, solid, veins, nests, chest, gate, exit, start,
    shape, sample: drawnSample, openAt,
    bossChamber: last,
    floorAt: drawnAt,
    roofAt: (x, z) => roofAt(shape(x, z)),
    // take a mined-out vein or broken nest away
    removeSolid(e) { g.remove(e.mesh); const i = solid.indexOf(e); if (i >= 0) solid.splice(i, 1); },
    unlockChest() { if (chest) { chest.unlocked = true; lockGlow.intensity = 4; } },
    openChest() { if (chest) { chest.open = true; lockGlow.intensity = 0; lid.rotation.x = -1.9; } },
    traps, cracks, secretChests, floorChests,
    // a trap whose plate (x, z) stands on, now set off (or null); each resets after a few seconds
    trapAt(x, z, t) {
      for (const tr of traps) {
        if (t - tr.fired < 5 || Math.hypot(x - tr.x, z - tr.z) > tr.r) continue;
        tr.fired = t;
        return tr;
      }
      return null;
    },
    inPit: (x, z) => { const s = shape(x, z); return s.pit && s.d < 0; },
    // whether the open cave runs straight from (ax, az) to (bx, bz): no rock wall, bend or unbroken
    // cracked wall in between (so name tags don't give away which tunnel is the true way)
    sees(ax, az, bx, bz) {
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      // (a tower floor's walls between two passages are thin, under a metre and a half: fine steps,
      // and any rock more than knee high counts)
      for (let k = 0.3; k < len - 0.3; k += 0.3) {
        if (shape(ax + dx * k / len, az + dz * k / len).d > 0.15) return false;
      }
      for (const c of cracks) {
        if (c.hits <= 0) continue;
        const s = Math.max(0, Math.min(1, ((c.x - ax) * dx + (c.z - az) * dz) / (len * len || 1)));
        if (Math.hypot(ax + dx * s - c.x, az + dz * s - c.z) < 1.6) return false;
      }
      return true;
    },
    // a cracked wall you're close to that hasn't given itself away yet
    crackNear(x, z) { return cracks.find((c) => !c.hinted && c.hits > 0 && Math.hypot(x - c.x, z - c.z) < 6) || null; },
    // hit a cracked wall; true when it gives way
    hitCrack(c, n = 1) {
      c.hits -= n;
      if (c.hits > 0) { c.mesh.position.x += (Math.random() - 0.5) * 0.06; return false; }
      g.remove(c.mesh);
      for (const e of c.parts) { const i = solid.indexOf(e); if (i >= 0) solid.splice(i, 1); }
      return true;
    },
    openSecret(e) { e.open = true; e.glow.intensity = 0; e.lid.rotation.x = -1.9; },
    update(t) {
      shaft.material.opacity = 0.09 + Math.sin(t * 1.3) * 0.03;
      for (const tr of traps) {
        const k = t - tr.fired;
        if (tr.kind === 'spikes') tr.moving.position.y = k < 0.15 ? -1.2 + k / 0.15 * 1.2 : k < 1.5 ? 0 : k < 2.5 ? -(k - 1.5) * 1.2 : -1.2;
        else if (tr.kind === 'flame') { tr.moving.visible = k < 1.2; tr.moving.scale.y = 0.6 + Math.abs(Math.sin(k * 14)) * 0.5; }
        else if (tr.kind === 'blades') { tr.moving.visible = k < 1.2; tr.moving.rotation.y = k * 12; }
        else if (tr.kind === 'arrows') { tr.moving.visible = k < 0.6; tr.moving.position.x = -5 + k * 18; }
        else if (tr.kind === 'collapse') {
          tr.moving.visible = k < 4.5;
          if (k < 4.5) for (const b of tr.moving.children) if (b.userData.bit != null) { b.visible = k < 0.9; b.position.y = 0.2 + k * 3 - k * k * 9; }
        }
        else if (tr.kind === 'rocks') { tr.moving.visible = k < 2.5; tr.moving.position.y = Math.max(0.5, ceiling - 0.8 - k * k * 30); }
        else { tr.moving.visible = k < 0.5; tr.moving.position.x = -2 + k * 8; }
      }
      for (const c of secretChests) if (!c.open) c.glow.intensity = 1.2 + Math.sin(t * 3) * 0.5;
      for (const c of floorChests) if (!c.open) c.glow.intensity = 1.2 + Math.sin(t * 3) * 0.5;
      gate?.pulse(t);
      if (chest?.unlocked && !chest.open) lockGlow.intensity = 3 + Math.sin(t * 4) * 1.2;
    },
    dispose() {
      g.traverse((o) => { o.geometry?.dispose(); if (o.material && !o.material.userData?.shared) o.material.dispose?.(); });
    },
  };
}

export const oreName = (id) => ITEMS[id]?.name || id;
