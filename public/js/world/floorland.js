// A floor of the Tower of Ascent as an open land (the plan, the ground and the creatures are in
// data/floorlands.mjs). The ground, trees, grass and water are drawn by the world's own land
// (world/land.js streams them in round you, reading the floor through world-layout's `sample`);
// this builds what stands on it:
//   - the town in the middle: a ring wall with four gates and their guards, houses, a paved square
//     with the stalls of the tower round it, the Floor Board, and the red light in the middle that
//     takes you back down to the Lobby;
//   - the boss room out in the land: a roofless hall of old stone whose door faces the town, with
//     the Floor Boss's chest and the green Rising Gate at its back (sealed until the boss falls);
//   - the hidden chests and the trap plates on the ways up to the boss room.
// It answers world.js the way a cave's depths do (depths.js), so the same code walks you round it.
import * as THREE from 'three';
import { maker } from './strongholds.js';
import { stoneWallMat } from './city.js';
import { mergeStill } from './merge.js';
import { marketStall } from './farms.js';
import { textTexture } from './spawn.js';
import { GlowLight } from './lightpool.js';
import { setLayer } from './depthlayer.js';
import { addClearing, removeClearing } from '../data/world-layout.mjs';
import { trapKit, makeTrap, animateTrap, trapOn } from './depths.js';
import { buildCharacter, animateCharacter, bodyHeight } from '../characters/model.js';
import { lazyCharacter, isShown } from '../characters/crowd.js';
import { wearGear } from '../characters/gear.js';
import { ITEMS, MARKETS } from '../data/items.mjs';
import { WORLDS } from '../data/rifts.mjs';
import { LOBBY_STALLS, floorWorld } from '../data/ascent.mjs';
import { floorLand, floorSample, LAND_AT, TOWN_R, TOWN_H, ROOM_R, roomAt } from '../data/floorlands.mjs';

const RACES = ['dwarf', 'elf', 'beastkin', 'hobbit', 'giant'];
const GUARD_GEAR = { weapon: 'iron_spear', body: 'knight_plate', head: 'knight_helm' };
const STALL_LOOK = {
  tower_potions: [['#e8f0d8', '#3a6a3a'], ['#d84a5a', '#5a8ad8', '#8ac85a']], tower_forge: [['#d8d0c0', '#5a3a2a'], ['#8a8f99', '#c9a64a', '#5a5a5a']],
  tower_kitchen: [['#f0e0c8', '#8a3a1a'], ['#9a5a2a', '#e0c090', '#c8a050']], tower_armoury: [['#d0d4dc', '#3a4a6a'], ['#9aa0a8', '#6a7078', '#c8c8d0']],
  tower_outfitter: [['#e0d8b8', '#6a5a2a'], ['#7a5a3a', '#ffb050', '#5a6a4a']],
};
const GATES = [0, Math.PI / 2, Math.PI, -Math.PI / 2]; // the town's four gates (0 faces +z, south)
const GATE_W = 5;      // half a gateway's width
const WALL_H = 7;
const PLAZA_R = 27;
const STALL_R = 19;
const BOARD = { x: 7.5, z: 11 };
const ROOF_COLS = ['#7a3a2a', '#5a4a3a', '#3a4a5a', '#6a5a3a', '#4a3a2a'];
const WALL_COLS = ['#d8ccb0', '#c8b898', '#e0d4bc', '#bfae90'];

const mat = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...more });

export function buildFloorLand(cave) {
  const n = cave.tower, P = floorLand(n), W = WORLDS[floorWorld(n)];
  const g = new THREE.Group();
  const solid = [];
  const own = []; // materials made here (the shared stone ones are not ours to dispose of)
  const made = (m) => { own.push(m); return m; };
  const tmp = {};
  const groundAt = (x, z) => floorSample(n, x, z, tmp).h;
  const tx = LAND_AT.x, tz = LAND_AT.z;
  const people = [];
  // (people are put in after the stone is merged: a body is never merged into the stone)
  const queued = [];
  const person = (B, ...a) => queued.push([B, ...a]);
  const placePeople = () => { for (const q of queued.splice(0)) placePerson(...q); };
  const placePerson = (B, race, x, z, facing, gear, y0 = 0) => {
    const body = lazyCharacter(() => { const b = buildCharacter({ race, form: 'humanoid', look: {} }); if (gear) wearGear(b, gear); return b; }, bodyHeight(race, 'humanoid'));
    body.position.set(x, y0, z);
    body.rotation.y = facing;
    B.g.add(body);
    people.push(body);
    B.solids.push({ x: B.cx + x, z: B.cz + z, r: 0.5, kind: 'wall', built: true, y: B.F + y0, height: 2 });
  };
  const guardGear = Object.fromEntries(Object.entries(GUARD_GEAR).map(([slot, id]) => [slot, ITEMS[id]]));

  // ---------- the town ----------
  const T = maker(tx, TOWN_H, tz);
  Object.assign(T, { cx: tx, cz: tz, F: TOWN_H });
  const stone = stoneWallMat(W.wall), stone2 = stoneWallMat(W.floor);
  const trim = made(mat('#c8b48a', { metalness: 0.2 })), dark = made(mat('#3a3630', { roughness: 0.9 }));
  const paving = made(mat(W.floor, { roughness: 0.9 }));
  const roofMats = ROOF_COLS.map((c) => made(mat(c))), wallMats = WALL_COLS.map((c) => made(mat(c)));
  const windowMat = made(mat('#ffe0a0', { emissive: '#ffb860', emissiveIntensity: 0.6 }));
  // the square, paved, with a ring of kerb round it (each a little above the next, so none flickers)
  T.cyl(trim, 0, -0.3, 0, PLAZA_R + 0.6, 0.45, 48);
  T.cyl(paving, 0, -0.3, 0, PLAZA_R, 0.5, 48);
  // the roads from the square to the gates
  for (const a of GATES) {
    const r0 = PLAZA_R - 1, r1 = TOWN_R + 4, m = T.box(paving, Math.sin(a) * (r0 + r1) / 2, -0.3, Math.cos(a) * (r0 + r1) / 2, 6, 0.38, r1 - r0);
    m.rotation.y = a;
  }
  // the ring wall, with a gateway (and a tower either side of it) at each of the four gates
  const N = 72, Rm = TOWN_R;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2;
    const nearGate = GATES.some((q) => Math.abs(Math.atan2(Math.sin(a - q), Math.cos(a - q))) * Rm < GATE_W + 1.5);
    if (nearGate) continue;
    const m = T.box(stone, Math.sin(a) * Rm, -1, Math.cos(a) * Rm, (2 * Math.PI * Rm) / N + 0.2, WALL_H + 1, 2);
    m.rotation.y = a;
    const cr = T.box(stone2, Math.sin(a) * Rm, WALL_H, Math.cos(a) * Rm, 1.6, 0.9, 2.2); // (battlements)
    cr.rotation.y = a;
    T.solid(Math.sin(a) * Rm, Math.cos(a) * Rm, 1.6, -1, WALL_H + 1);
  }
  for (const a of GATES) {
    for (const s of [-1, 1]) {
      const b = a + (s * (GATE_W + 2.6)) / Rm, x = Math.sin(b) * Rm, z = Math.cos(b) * Rm;
      T.cyl(stone, x, -1, z, 2.8, WALL_H + 5, 14);
      T.cone(roofMats[0], x, WALL_H + 4, z, 3.4, 4, 14);
      T.solidDisc(x, z, 3, -1, WALL_H + 5);
      // a guard either side of the gate, outside
      const gx = Math.sin(a + (s * (GATE_W - 1.5)) / Rm) * (Rm + 3), gz = Math.cos(a + (s * (GATE_W - 1.5)) / Rm) * (Rm + 3);
      person(T, RACES[(GATES.indexOf(a) * 2 + (s > 0 ? 0 : 1)) % RACES.length], gx, gz, a, guardGear);
    }
    // the arch over the gateway
    const m = T.box(stone, Math.sin(a) * Rm, WALL_H - 1.5, Math.cos(a) * Rm, GATE_W * 2 + 1, 2.4, 2.4);
    m.rotation.y = a;
  }
  // the houses, between the square and the wall, kept off the four roads
  const rnd = (() => { let s = (n * 2654435761) >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * Math.PI * 2 + 0.07, r = k % 2 ? 50 : 38;
    if (GATES.some((q) => Math.abs(Math.atan2(Math.sin(a - q), Math.cos(a - q))) * r < 9)) continue;
    const w = 7 + rnd() * 3, d = 6 + rnd() * 2, h = 4 + rnd() * 1.5, x = Math.sin(a) * r, z = Math.cos(a) * r;
    const body = T.box(wallMats[k % wallMats.length], x, -0.5, z, w, h + 0.5, d);
    body.rotation.y = a;
    const roof = T.mesh(new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.6, 3, 4), roofMats[k % roofMats.length], x, h + 1.5, z);
    roof.rotation.y = a + Math.PI / 4;
    roof.scale.set(w / Math.hypot(w, d) * 1.42, 1, d / Math.hypot(w, d) * 1.42);
    // a door and two windows, on the side facing the square
    const fx = -Math.sin(a), fz = -Math.cos(a);
    const door = T.box(dark, x + fx * (d / 2 + 0.03), 0, z + fz * (d / 2 + 0.03), 1.3, 2.3, 0.1); door.rotation.y = a;
    for (const s of [-1, 1]) { const wdw = T.box(windowMat, x + fx * (d / 2 + 0.03) + Math.cos(a) * s * (w / 3), 1.6, z + fz * (d / 2 + 0.03) - Math.sin(a) * s * (w / 3), 1, 0.9, 0.1); wdw.rotation.y = a; }
    // (solid: a row of circles along its length)
    const steps = Math.ceil(w / d) + 1;
    for (let i = 0; i < steps; i++) { const u = (i / (steps - 1) - 0.5) * (w - d); T.solid(x + Math.cos(a) * u, z - Math.sin(a) * u, d / 2 + 0.2, -0.5, h + 3); }
  }
  // the stalls of the tower round the square, facing its middle
  const keeperOf = (i) => RACES[(i * 2 + 1) % RACES.length];
  const stalls = LOBBY_STALLS.map(({ id, a: deg }, i) => {
    const a = (deg * Math.PI) / 180, sx = Math.sin(a), sz = Math.cos(a), rot = a + Math.PI;
    const { group, solid: parts, size } = marketStall(MARKETS[id].name, ...STALL_LOOK[id], bodyHeight(keeperOf(i), 'humanoid'));
    group.position.set(sx * STALL_R, 0, sz * STALL_R);
    group.rotation.y = rot;
    T.g.add(group);
    const c = Math.cos(rot), sn = Math.sin(rot);
    const local = (lx, lz) => ({ x: sx * STALL_R + lx * c + lz * sn, z: sz * STALL_R - lx * sn + lz * c });
    for (const [lx, lz, r, height, lift] of parts) { const w = local(lx, lz); T.solids.push({ x: tx + w.x, z: tz + w.z, r, kind: 'wall', built: true, y: TOWN_H + (lift || 0), height, ...(lift ? { camOnly: true } : {}) }); }
    const st = { id, name: MARKETS[id].name, keeper: local(0, -0.45 * size[2]), front: local(0, 2 * size[2]), rot };
    person(T, keeperOf(i), st.keeper.x, st.keeper.z, rot);
    return st;
  });
  // the Floor Board, by the red light
  T.box(dark, BOARD.x, 0, BOARD.z, 3, 2.6, 0.3);
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.8), made(new THREE.MeshBasicMaterial({ map: textTexture(`Floor ${n} Board`, { board: true }) })));
  boardFace.position.set(BOARD.x, 1.9, BOARD.z - 0.17);
  boardFace.rotation.y = Math.PI;
  T.g.add(boardFace);
  T.solidLine(BOARD.x - 1.2, BOARD.z, BOARD.x + 1.2, BOARD.z, 0, 2.6, 0.45);
  // townsfolk about the square
  for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.4, r = 9 + (k % 3) * 2.5; person(T, RACES[k % RACES.length], Math.sin(a) * r, Math.cos(a) * r, a + Math.PI * (k % 2)); }
  T.light(0, 9, 0, '#ffd890', 40, 40);
  mergeStill(T.g, { cell: 80 });
  for (const l of T.lights) T.g.add(l);
  placePeople();

  // the red light in the middle of the square: the way back down to the Lobby
  const exit = { x: tx, z: tz };
  const outMat = made(new THREE.MeshBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }));
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 14, 16, 1, true), outMat);
  shaft.position.set(0, 7, 0);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.3, 24), setLayer(made(new THREE.MeshBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: 0.85 })), 2));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.26;
  const redGlow = new GlowLight('#ff5040', 6, 10, 1.6);
  redGlow.position.y = 4;
  T.g.add(shaft, ring, redGlow);
  // you arrive a few steps from it, facing the south gate
  const start = { x: tx, z: tz + 5, heading: 0 };
  T.g.position.set(tx, TOWN_H, tz);
  g.add(T.g);
  solid.push(...T.solids);

  // ---------- the boss room ----------
  const R0 = roomAt(n);
  const H = maker(R0.x, R0.y, R0.z);
  Object.assign(H, { cx: R0.x, cz: R0.z, F: R0.y });
  const hallStone = stoneWallMat(W.wall), hallFloor = made(mat(W.floor, { roughness: 0.95 }));
  const S = ROOM_R, DOOR = 3.5, HALL_H = 11;
  const local = new THREE.Group(); // (built facing +z, then turned so its door faces the town)
  const L = maker(0, 0, 0);
  L.box(hallFloor, 0, -1.5, 0, S * 2 + 2, 1.6, S * 2 + 2);
  // steps up to the door
  L.box(hallFloor, 0, -1.5, S + 2, DOOR * 2 + 4, 1.55, 3);
  for (const [x0, z0, x1, z1] of [[-S, -S, S, -S], [-S, -S, -S, S], [S, -S, S, S], [-S, S, -DOOR, S], [DOOR, S, S, S]]) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    L.box(hallStone, (x0 + x1) / 2, -1.5, (z0 + z1) / 2, x0 === x1 ? 2 : len + 2, HALL_H + 1.5, x0 === x1 ? len + 2 : 2);
  }
  L.box(hallStone, 0, HALL_H - 2.5, S, DOOR * 2 + 2, 2.5, 2.2); // (the lintel)
  // pillars down both sides, a broken one or two, and a dais at the back for the gate
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) {
    const z = -S + 6 + k * 8.5, tall = (k + (s > 0 ? 1 : 0)) % 3 === 0 ? 5 : HALL_H - 1;
    L.cyl(hallStone, s * (S - 5), 0, z, 1.1, tall, 12);
  }
  L.box(trim, 0, 0, -S + 5, 10, 0.5, 6);
  const bannerMat = made(mat('#6a1a1a', { side: THREE.DoubleSide }));
  for (const s of [-1, 1]) L.mesh(new THREE.PlaneGeometry(2.2, 5), bannerMat, s * 7, 6, -S + 1.1);
  local.add(L.g);
  local.rotation.y = R0.facing;
  H.g.add(local);
  mergeStill(local, { cell: 60 });
  // its solid walls, turned the same way
  const turn = (lx, lz) => ({ x: lx * Math.cos(R0.facing) + lz * Math.sin(R0.facing), z: -lx * Math.sin(R0.facing) + lz * Math.cos(R0.facing) });
  const wallSolid = (x0, z0, x1, z1) => { const a = turn(x0, z0), b = turn(x1, z1); H.solidLine(a.x, a.z, b.x, b.z, -1, HALL_H, 1.3); };
  wallSolid(-S, -S, S, -S); wallSolid(-S, -S, -S, S); wallSolid(S, -S, S, S); wallSolid(-S, S, -DOOR - 0.5, S); wallSolid(DOOR + 0.5, S, S, S);
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const p = turn(s * (S - 5), -S + 6 + k * 8.5); H.solid(p.x, p.z, 1.2, 0, HALL_H); }
  H.light(0, 8, 0, W.light || '#ffe8c0', 30, 34);
  for (const l of H.lights) H.g.add(l);
  H.g.position.set(R0.x, R0.y, R0.z);
  g.add(H.g);
  solid.push(...H.solids);
  const roomPt = (lx, lz) => { const p = turn(lx, lz); return { x: R0.x + p.x, z: R0.z + p.z }; };
  const hallTop = R0.y + 0.1; // (the hall's floor: its slab stands 0.1 m proud of the levelled ground)

  // its chest, beside the dais (the Floor Boss's, the first time you beat it)
  const wood = made(mat('#6a4a2a', { roughness: 0.8 })), iron = made(mat('#c9a64a', { metalness: 0.8, roughness: 0.35 }));
  function makeChest(x, z, facing, y = groundAt(x, z)) {
    const cg = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.7, 0.8), wood);
    box.position.y = 0.35;
    const lid = new THREE.Group();
    const lidMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 1.3, 12, 1, false, 0, Math.PI), wood);
    lidMesh.rotation.z = Math.PI / 2;
    lid.add(lidMesh);
    lid.position.set(0, 0.7, 0);
    for (const s of [-0.5, 0.5]) { const band = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.74, 0.84), iron); band.position.set(s, 0.36, 0); cg.add(band); }
    const glow = new GlowLight('#ffd76a', 0, 6, 1.5);
    glow.position.y = 1.2;
    cg.add(box, lid, glow);
    cg.position.set(x, y, z);
    cg.rotation.y = facing;
    g.add(cg);
    return { x, z, y, r: 0.9, kind: 'chest', open: false, unlocked: false, lid, glow, height: 1.2 };
  }
  const cp = roomPt(6, -S + 5);
  const chest = makeChest(cp.x, cp.z, R0.facing, hallTop + 0.5);
  solid.push(chest);

  // the Rising Gate on the dais at the back: green, the way up; grey and dark until the boss falls
  const gp = roomPt(0, -S + 5), gy = hallTop + 0.5;
  const ringMat = setLayer(made(new THREE.MeshBasicMaterial({ color: '#38f060', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })), 2);
  const gateRing = new THREE.Mesh(new THREE.RingGeometry(1.25, 1.7, 32), ringMat);
  gateRing.rotation.x = -Math.PI / 2;
  gateRing.position.set(gp.x, gy + 0.05, gp.z);
  const beamMat = made(new THREE.MeshBasicMaterial({ color: '#14c83c', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  const gateBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.6, 9, 20, 1, true), beamMat);
  gateBeam.position.set(gp.x, gy + 4.5, gp.z);
  const gateGlow = new GlowLight('#50ff78', 30, 18, 1.5);
  gateGlow.position.set(gp.x, gy + 3, gp.z);
  g.add(gateRing, gateBeam, gateGlow);
  const gate = {
    x: gp.x, z: gp.z, r: 1.3, open: true,
    set(open) { gate.open = open; ringMat.color.set(open ? '#38f060' : '#8a8f98'); ringMat.opacity = open ? 0.85 : 0.45; gateBeam.visible = open; gateGlow.color.set(open ? '#50ff78' : '#6a707a'); },
    pulse(t) { beamMat.opacity = 0.26 + Math.sin(t * 3) * 0.08; },
  };
  const room = { x: R0.x, z: R0.z, y: hallTop, r: S, boss: roomPt(0, -2), door: roomPt(0, S + 3) };
  const inRoom = (x, z) => { const dx = x - R0.x, dz = z - R0.z, lx = dx * Math.cos(R0.facing) - dz * Math.sin(R0.facing), lz = dx * Math.sin(R0.facing) + dz * Math.cos(R0.facing); return Math.abs(lx) < S + 1 && Math.abs(lz) < S + 1; };

  // ---------- hidden chests out in the land (some of them bite: world.js decides) ----------
  const rockMat = made(mat(W.wall, { roughness: 1, flatShading: true }));
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const floorChests = P.chests.map((c) => {
    const x = LAND_AT.x + c.x, z = LAND_AT.z + c.z;
    const e = makeChest(x, z, c.facing);
    Object.assign(e, { floor: true, unlocked: true });
    e.glow.intensity = 0.5;
    // (tucked in among a few rocks)
    for (let k = 0; k < 3; k++) {
      const a = c.facing + Math.PI + (k - 1) * 0.9, rx = x + Math.sin(a) * 1.9, rz = z + Math.cos(a) * 1.9;
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.position.set(rx, groundAt(rx, rz) + 0.3, rz);
      rock.scale.set(1 + k * 0.2, 0.8 + (k % 2) * 0.5, 1.1);
      rock.rotation.y = k * 1.7;
      g.add(rock);
      solid.push({ x: rx, z: rz, r: 0.9, kind: 'wall', y: rock.position.y - 0.8, height: 1.6 });
    }
    solid.push(e);
    return e;
  });

  // no wild trees or rocks in the town or the boss room (and no grass on the square or the hall's floor):
  // world-layout's clearings, taken away again when the floor is left
  const clear = [{ x: tx, z: tz, r: TOWN_R + 6 }, { x: room.x, z: room.z, r: S * 1.8 }];
  for (const c of clear) addClearing(c);

  // ---------- trap plates on the ways up to the boss room, hidden ----------
  const kit = trapKit(W.wall, W.ground || W.floor);
  own.push(kit.rockMat, kit.plateMat, kit.steel, kit.seamMat, kit.holeMat, kit.flameMat);
  const traps = P.traps.map((tr) => makeTrap(kit, g, tr.kind, LAND_AT.x + tr.x, LAND_AT.z + tr.z, tr.across, true, groundAt));

  // ---------- what world.js asks of a place underground ----------
  const R = P.R;
  const sample = (x, z, out = {}) => floorSample(n, x, z, out);
  // the ground you stand on: the hall's floor inside the boss room, the land everywhere else
  // (the town's paved square stands 0.2 m proud of the ground)
  const floorAt = (x, z) => (inRoom(x, z) ? Math.max(hallTop, groundAt(x, z)) : Math.hypot(x - tx, z - tz) < PLAZA_R ? TOWN_H + 0.2 : groundAt(x, z));
  const edgeOf = (x, z) => Math.hypot(x - tx, z - tz) - R * 0.95;
  return {
    cave, open: true, world: null, theme: null, layout: null, group: g, solid,
    land: P, town: { x: tx, z: tz, r: TOWN_R }, room, gate, exit, start, chest,
    veins: [], nests: [], cracks: [], secretChests: [], floorChests, traps,
    sample, floorAt,
    // you may walk anywhere inside the ring of mountains
    openAt: (x, z, r = 0) => edgeOf(x, z) < -r,
    shape: (x, z) => ({ d: edgeOf(x, z), floor: groundAt(x, z), pit: false }),
    roofAt: () => Infinity,
    inPit: () => false,
    inRoom,
    // nothing but the hills between two points (name tags behind a hill are hidden)
    sees(ax, az, bx, bz) {
      const ya = floorAt(ax, az) + 1.6, yb = floorAt(bx, bz) + 1.6, dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
      for (let k = 6; k < len - 4; k += 6) { const f = k / len; if (groundAt(ax + dx * f, az + dz * f) > ya + (yb - ya) * f + 0.4) return false; }
      return true;
    },
    removeSolid(e) { g.remove(e.mesh); const i = solid.indexOf(e); if (i >= 0) solid.splice(i, 1); },
    unlockChest() { chest.unlocked = true; chest.glow.intensity = 4; },
    openChest() { chest.open = true; chest.glow.intensity = 0; chest.lid.rotation.x = -1.9; },
    openSecret(e) { e.open = true; e.glow.intensity = 0; e.lid.rotation.x = -1.9; },
    trapAt: (x, z, t) => trapOn(traps, x, z, t),
    crackNear: () => null,
    hitCrack: () => false,
    // what the use key does here: the stalls and the Floor Board in the town
    useLabel(x, z, onEvent) {
      const at = (p, r) => Math.hypot(x - tx - p.x, z - tz - p.z) < r;
      if (at({ x: BOARD.x, z: BOARD.z - 1.5 }, 2.4)) return [`Read the Floor ${n} Board`, () => onEvent?.('ascent')];
      const st = stalls.find((s) => at(s.front, 2.6));
      return st ? [st.name, () => onEvent?.('market', st.id)] : null;
    },
    update(t) {
      outMat.opacity = 0.2 + Math.sin(t * 1.3) * 0.04;
      for (const tr of traps) animateTrap(tr, t, 7);
      for (const c of floorChests) if (!c.open) c.glow.intensity = 0.5 + Math.sin(t * 3) * 0.25;
      gate.pulse(t);
      if (chest.unlocked && !chest.open) chest.glow.intensity = 3 + Math.sin(t * 4) * 1.2;
      for (const b of people) if (isShown(b)) animateCharacter(b, t, 0);
    },
    dispose() {
      for (const c of clear) removeClearing(c);
      for (const b of people) b.parent?.remove(b); // (their bodies' parts may be shared: left alone)
      g.traverse((o) => o.geometry?.dispose());
      for (const m of own) { m.map?.dispose(); m.dispose(); }
    },
  };
}
