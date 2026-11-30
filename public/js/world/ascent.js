// The Tower of Ascent (rules and numbers in data/ascent.mjs): the tower itself, built when you come
// near, with its guards and its Lobby.
//
// The tower is a round keep on a stone plinth whose tiers narrow as they rise, each ringed with
// glowing windows; above the last of them it has no top at all: its shaft climbs on through the
// clouds and thins away into the sky. The stone is one merged piece (a handful of draw calls). Guards stand either side of its
// door. Inside the door is the Lobby: a round hall 52 m across with a ring of pillars, the stalls
// of the tower round its wall (potions, a forge, a kitchen, armour, supplies), climbers resting in
// between, the Climbers' Board by the door and the Teleporter in the middle, with two more guards.
// The floors themselves are mazes built like a cave's depths (world/depths.js); world.js takes you
// to them and back.
import * as THREE from 'three';
import { onLayer, setLayer } from './depthlayer.js';
import { stoneWallMat } from './city.js';
import { mergeStill } from './merge.js';
import { solidFloors } from './solidfloors.js';
import { maker } from './strongholds.js';
import { marketStall } from './farms.js';
import { textTexture } from './spawn.js';
import { buildCharacter, animateCharacter, bodyHeight } from '../characters/model.js';
import { lazyCharacter, isShown } from '../characters/crowd.js';
import { wearGear } from '../characters/gear.js';
import { heightAt } from '../data/world-layout.mjs';
import { siteGround } from '../data/sites.mjs';
import { ITEMS, MARKETS } from '../data/items.mjs';
import { ASCENT_NAME, HALL_R, WALL_T, TOWER_R, HALL_H, DOOR, DOOR_H, STAIR_R, LOBBY_STALLS, ascentPlace } from '../data/ascent.mjs';

const MATS = new Map();
const cached = (k, make) => { if (!MATS.has(k)) MATS.set(k, make()); return MATS.get(k); };
const plain = (color, r = 0.85, m = 0) => cached(`p${color}${r}${m}`, () => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m }));
const glowing = (color, k = 1.6) => cached(`g${color}${k}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.5 }));

// the tiers above the hall: [radius, top]; the shaft into the sky stands on the last
const TIERS = [[TOWER_R, 64], [TOWER_R - 3, 124], [TOWER_R - 6, 178], [TOWER_R - 9, 226], [TOWER_R - 12, 266], [TOWER_R - 14.5, 298]];
const SKY_H = 1500; // how far the shaft climbs on above the last tier before the sky takes it
const CLOUDS = [[150, 300], [520, 380], [960, 460]]; // the clouds it passes through: [height above the last tier, width]
const PILLAR_R = HALL_R - 4.5; // the ring of pillars round the Lobby
const STALL_R = HALL_R - 8.5;  // the stalls stand inside it, facing the middle
const BOARD = { x: 7, z: HALL_R - 3.5 }; // the Climbers' Board, inside the door (the door faces +z)
const RACES = ['dwarf', 'elf', 'beastkin', 'hobbit', 'giant'];
const GUARD_GEAR = { weapon: 'iron_spear', body: 'knight_plate', head: 'knight_helm' };
// the awning and goods of each stall: [the two colours of its cloth, its goods]
const STALL_LOOK = {
  tower_potions: [['#e8f0d8', '#3a6a3a'], ['#d84a5a', '#5a8ad8', '#8ac85a']], tower_forge: [['#d8d0c0', '#5a3a2a'], ['#8a8f99', '#c9a64a', '#5a5a5a']],
  tower_kitchen: [['#f0e0c8', '#8a3a1a'], ['#9a5a2a', '#e0c090', '#c8a050']], tower_armoury: [['#d0d4dc', '#3a4a6a'], ['#9aa0a8', '#6a7078', '#c8c8d0']],
  tower_outfitter: [['#e0d8b8', '#6a5a2a'], ['#7a5a3a', '#ffb050', '#5a6a4a']],
};
// a strip of the tower's wall whose top fades away (v runs up the shaft): `g` is how solid each row is
const fadeTex = (rows) => {
  const d = new Uint8Array(rows.length * 4);
  rows.forEach((g, i) => d.set([255, g * 255, 255, 255], i * 4));
  const t = new THREE.DataTexture(d, 1, rows.length);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
};
const fading = (n, from) => Array.from({ length: n }, (_, i) => Math.min(1, Math.max(0, (1 - i / (n - 1)) / (1 - from))));
const skyStone = () => cached('sky', () => new THREE.MeshStandardMaterial({ color: '#8a8478', roughness: 0.85, transparent: true, alphaMap: fadeTex(fading(32, 0.3)) }));
// its windows: rings of light every so often, fading with the stone
const skyWindows = () => cached('skyw', () => {
  const rows = fading(512, 0.3).map((g, i) => (i % 10 === 4 ? g * 0.85 : 0));
  const t = fadeTex(rows);
  t.magFilter = THREE.NearestFilter;
  return new THREE.MeshBasicMaterial({ color: '#ffd890', transparent: true, alphaMap: t, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); // (drawn just in front of the stone, so the two never flicker from far off)
});
// a soft white bank of cloud (one picture for all of them)
const cloudMat = (flat = false) => cached('cloud' + flat, () => {
  const N = 64, d = new Uint8Array(N * N * 4);
  const puffs = [[0.5, 0.5, 0.3], [0.3, 0.55, 0.2], [0.7, 0.45, 0.22], [0.42, 0.36, 0.16], [0.6, 0.64, 0.17]];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let a = 0;
    for (const [px, py, r] of puffs) a += Math.max(0, 1 - Math.hypot(x / N - px, y / N - py) / r) ** 2;
    d.set([255, 255, 255, Math.min(1, a) * 235], (y * N + x) * 4);
  }
  const map = new THREE.DataTexture(d, N, N);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const opt = { map, transparent: true, depthWrite: false, fog: false };
  return flat ? new THREE.MeshBasicMaterial({ ...opt, side: THREE.DoubleSide }) : new THREE.SpriteMaterial(opt);
});
const BUILD_AT = 1400, DROP_AT = 1800;

function buildAscent(at) {
  const ground = siteGround(at, TOWER_R + 6);
  const F = ground.top + 0.3;
  const cx = at.x, cz = at.z;
  const B = maker(cx, F, cz);
  const wallM = stoneWallMat('#8a8478'), wall2M = stoneWallMat('#726c62');
  const trimM = plain('#c8b48a', 0.6, 0.3), darkM = plain('#3a3630', 0.9), floorM = plain('#5e5a54', 0.7);
  const glowM = glowing('#ffd890', 1.5);

  // the plinth (down into the slope) and broad steps up to the door if the ground falls away
  const P = TOWER_R + 5, plinthLow = Math.min(-1.5, ground.low - F - 1.5);
  B.box(wall2M, 0, plinthLow, 0, 2 * P, -plinthLow, 2 * P);
  // (its trim is a frame round the plinth's edge, not a slab under its top: two tops at one height,
  // or nearly, flickered from the air)
  for (const sg of [-1, 1]) {
    B.box(trimM, 0, -0.5, sg * (P + 0.15), 2 * P + 0.6, 0.5, 0.3);
    B.box(trimM, sg * (P + 0.15), -0.5, 0, 0.3, 0.5, 2 * P);
  }
  B.floor(-P, P, -P, P, 0, -plinthLow);
  let steps = 0;
  let outside = heightAt(cx, cz + P + 6) - F;
  if (outside < -0.3) {
    steps = Math.max(4, -outside * 1.8);
    outside = Math.min(-0.3, heightAt(cx, cz + P + steps) - F);
    B.stair(wall2M, 'z', -6, 6, P, P + steps, 0, outside, outside - 1.5);
    B.solidLine(-6.6, P, -6.6, P + steps, outside, 1.2 - outside, 0.6);
    B.solidLine(6.6, P, 6.6, P + steps, outside, 1.2 - outside, 0.6);
    for (const sx of [-1, 1]) B.box(wallM, sx * 6.6, outside - 1.5, P + steps / 2, 1.2, 2.7 - outside, steps);
  }

  // the Lobby's wall: a ring of stone blocks, with the tall door facing south (+z)
  const Rm = HALL_R + WALL_T / 2, N = 48, seg = (2 * Math.PI * Rm) / N + 0.15;
  const doorA = (DOOR + 0.6) / Rm;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2, gap = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < doorA;
    const y0 = gap ? DOOR_H : 0;
    const m = B.box(wallM, Math.sin(a) * Rm, y0, Math.cos(a) * Rm, seg, TIERS[0][1] - y0, WALL_T);
    m.rotation.y = a;
  }
  const ringSolids = (R, y, h, skipDoor) => {
    const n = Math.ceil((2 * Math.PI * R) / 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, gap = skipDoor && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < (DOOR + 1.3) / R;
      if (gap) B.solid(Math.sin(a) * R, Math.cos(a) * R, 1.3, DOOR_H, h - DOOR_H);
      else B.solid(Math.sin(a) * R, Math.cos(a) * R, 1.3, y, h);
    }
  };
  ringSolids(Rm, 0, TIERS[0][1], true);
  // the doorway: jambs, a lintel with the tower's name over it, and a brazier either side
  for (const sx of [-1, 1]) {
    B.box(wall2M, sx * (DOOR + 0.8), 0, TOWER_R + 0.3, 1.6, DOOR_H + 1, 1.4);
    B.solid(sx * (DOOR + 0.8), TOWER_R + 0.4, 1, 0, DOOR_H + 1);
    B.cyl(trimM, sx * (DOOR + 4), 0, TOWER_R + 2.2, 0.45, 2, 8, 0.75);
    B.cone(glowM, sx * (DOOR + 4), 2, TOWER_R + 2.2, 0.65, 1.4, 8);
    B.solid(sx * (DOOR + 4), TOWER_R + 2.2, 0.8, 0, 2.2);
  }
  B.box(trimM, 0, DOOR_H, TOWER_R + 0.3, 2 * DOOR + 4, 1.2, 1.6);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshBasicMaterial({ map: textTexture(ASCENT_NAME, { board: true }) }));
  sign.position.set(0, DOOR_H + 2.4, TOWER_R + 0.55);
  B.g.add(sign);
  B.light(0, 5, TOWER_R + 4, '#ffc870', 40, 26);

  // the tiers: each a little narrower, with a stone band at its foot, glowing windows round it and
  // battlements at its top; the spire and its crown of light on the last
  let y0 = TIERS[0][1];
  B.box(trimM, 0, HALL_H + 1.5, TOWER_R + 0.05, 6, 0.8, 0.4); // (a ledge over the door, to break the wall)
  TIERS.forEach(([r, top], k) => {
    const from = k === 0 ? DOOR_H + 2.5 : y0;
    if (k > 0) B.cyl(wallM, 0, y0, 0, r, top - y0, 28);
    B.cyl(trimM, 0, top - 1, 0, r + 0.7, 1.4, 28);
    if (k > 0) B.cyl(darkM, 0, y0, 0, r + 0.4, 1, 28);
    const wins = Math.max(6, Math.round(r * 0.6));
    for (let row = from + 4; row < top - 6; row += 14) {
      for (let i = 0; i < wins; i++) {
        const a = ((i + (row / 14) * 0.5) / wins) * Math.PI * 2;
        if (k === 0 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.4 && row < HALL_H + 6) continue;
        const w = B.box(glowM, Math.sin(a) * (r + 0.02), row, Math.cos(a) * (r + 0.02), 1.1, 4, 0.2);
        w.rotation.y = a;
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const m = B.box(wallM, Math.sin(a) * (r - 0.4), top + 0.4, Math.cos(a) * (r - 0.4), 1.8, 1.8, 1);
      m.rotation.y = a;
    }
    if (k > 0) ringSolids(r - 1, y0, top - y0 + 2.2, false);
    const h = r * 0.7;
    B.floor(-h, h, -h, h, top + 0.4, 1.4); // (a ledge to land on: the next tier stands on it)
    y0 = top;
  });
  // above the last tier the tower has no top: its shaft climbs on through the clouds and thins away
  // into the sky (three pieces and six clouds, none of them merged: they are see-through)
  const [rTop, yTop] = TIERS[TIERS.length - 1];
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 0.72, rTop - 1.4, SKY_H, 28, 1, true), skyStone());
  shaft.position.set(0, yTop + SKY_H / 2, 0);
  const lights = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 0.72 + 0.1, rTop - 1.3, SKY_H, 28, 1, true), skyWindows());
  lights.position.copy(shaft.position);
  const sky = [shaft, lights];
  CLOUDS.forEach(([y, size], i) => {
    const bank = new THREE.Sprite(cloudMat());
    bank.position.set(0, yTop + y, 0);
    bank.scale.set(size, size * 0.3, 1);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.3, size * 1.3), cloudMat(true));
    sheet.rotation.set(-Math.PI / 2, 0, i * 2.1);
    sheet.position.set(0, yTop + y - 4, 0);
    sheet.userData.noCam = true;
    sky.push(bank, sheet);
  });
  B.solid(0, 0, rTop - 1.2, yTop, SKY_H);

  // ---------- the Lobby: a stone floor with rings set in it, a ceiling, and a ring of pillars ----------
  B.cyl(floorM, 0, 0, 0, HALL_R + 0.5, 0.06, 48);
  for (const r of [STAIR_R + 0.6, 9, PILLAR_R - 2.5]) {
    const ring = B.mesh(new THREE.RingGeometry(r - 0.18, r, 56), onLayer(trimM, 1), 0, 0.08, 0);
    ring.rotation.x = -Math.PI / 2;
  }
  const ceil = B.mesh(new THREE.CircleGeometry(HALL_R + 0.5, 48), darkM, 0, HALL_H, 0);
  ceil.rotation.x = Math.PI / 2;
  // (the ceiling's slab: three pieces that cover the round hall without poking out of the tower)
  for (const [hx, hz] of [[HALL_R, HALL_R / 2], [HALL_R / 2, HALL_R], [HALL_R * 0.71, HALL_R * 0.71]]) B.floor(-hx, hx, -hz, hz, HALL_H + 1, 1);
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * Math.PI * 2, x = Math.sin(a) * PILLAR_R, z = Math.cos(a) * PILLAR_R;
    B.cyl(wall2M, x, 0, z, 1, HALL_H, 12);
    B.cyl(trimM, x, 0, z, 1.4, 0.7, 12);
    B.cyl(trimM, x, HALL_H - 0.7, z, 1.4, 0.7, 12);
    B.box(glowM, x - Math.sin(a) * 1.02, 6, z - Math.cos(a) * 1.02, 0.3, 1.4, 0.3);
    B.solid(x, z, 1.1, 0, HALL_H);
  }
  // the Teleporter in the middle: four standing stones with a light in each, round a ring of light
  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * Math.PI * 2, x = Math.sin(a) * (STAIR_R + 1.6), z = Math.cos(a) * (STAIR_R + 1.6);
    B.box(darkM, x, 0, z, 0.8, 3.2, 0.8).rotation.y = a;
    B.box(glowM, x - Math.sin(a) * 0.42, 1.9, z - Math.cos(a) * 0.42, 0.3, 0.7, 0.06).rotation.y = a;
    B.solid(x, z, 0.6, 0, 3.2);
  }
  // the Climbers' Board, by the door
  B.box(darkM, BOARD.x, 0, BOARD.z, 3, 2.6, 0.3);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.8), new THREE.MeshBasicMaterial({ map: textTexture("Climbers' Board", { board: true }) }));
  board.position.set(BOARD.x, 1.9, BOARD.z - 0.17);
  board.rotation.y = Math.PI;
  B.g.add(board);
  B.solidLine(BOARD.x - 1.2, BOARD.z, BOARD.x + 1.2, BOARD.z, 0, 2.6, 0.45);
  // the stalls round the wall, each facing the middle; the forge has its anvil and fire beside it
  const keeperOf = (i) => RACES[(i * 2 + 1) % RACES.length];
  const stalls = LOBBY_STALLS.map(({ id, a: deg }, i) => {
    const a = (deg * Math.PI) / 180, sx = Math.sin(a), sz = Math.cos(a), rot = a + Math.PI;
    const { group, solid, size } = marketStall(MARKETS[id].name, ...STALL_LOOK[id], bodyHeight(keeperOf(i), 'humanoid'));
    group.position.set(sx * STALL_R, 0, sz * STALL_R);
    group.rotation.y = rot;
    B.g.add(group);
    const c = Math.cos(rot), sn = Math.sin(rot);
    const local = (lx, lz) => ({ x: sx * STALL_R + lx * c + lz * sn, z: sz * STALL_R - lx * sn + lz * c });
    for (const [lx, lz, r, height, lift] of solid) { const w = local(lx, lz); B.solids.push({ x: cx + w.x, z: cz + w.z, r, kind: 'wall', built: true, y: F + (lift || 0), height, ...(lift ? { camOnly: true } : {}) }); }
    if (MARKETS[id].forge) {
      const an = local(3.2, 0.4), fire = local(3.4, -1.4);
      B.box(darkM, an.x, 0, an.z, 0.5, 0.6, 0.5); B.box(plain('#4a4e56', 0.5, 0.7), an.x, 0.6, an.z, 1, 0.3, 0.45).rotation.y = rot;
      B.box(wall2M, fire.x, 0, fire.z, 1.6, 1.2, 1.6).rotation.y = rot; B.box(glowing('#ff7a2a', 2), fire.x, 1.2, fire.z, 1, 0.15, 1).rotation.y = rot;
      B.solid(an.x, an.z, 0.6, 0, 1); B.solid(fire.x, fire.z, 1, 0, 1.4);
      B.light(fire.x, 2.2, fire.z, '#ff8a3a', 20, 12);
    }
    return { id, name: MARKETS[id].name, keeper: local(0, -0.45 * size[2]), front: local(0, 2 * size[2]), rot };
  });
  B.light(0, HALL_H - 2, 0, '#ffd890', 70, 60);

  mergeStill(B.g, { cell: 80 });
  B.g.add(...sky);
  for (const l of B.lights) B.g.add(l);

  // ---------- the people: guards, the stalls' keepers, and climbers resting (built only when you are near) ----------
  const people = [];
  const person = (race, x, z, facing, gear) => {
    const body = lazyCharacter(() => { const b = buildCharacter({ race, form: 'humanoid', look: {} }); if (gear) wearGear(b, gear); return b; }, bodyHeight(race, 'humanoid'));
    body.position.set(x, 0, z);
    body.rotation.y = facing;
    B.g.add(body);
    people.push(body);
    B.solids.push({ x: cx + x, z: cz + z, r: 0.5, kind: 'wall', built: true, y: F, height: 2 });
  };
  const guardGear = Object.fromEntries(Object.entries(GUARD_GEAR).map(([slot, id]) => [slot, ITEMS[id]]));
  // (outside the door they stand on the plinth: it is level out to the steps)
  for (const sx of [-1, 1]) {
    person(RACES[sx > 0 ? 0 : 2], sx * (DOOR + 1.9), TOWER_R + 1.6, 0, guardGear);
    person(RACES[sx > 0 ? 1 : 4], sx * (DOOR + 1.2), HALL_R - 2, Math.PI, guardGear);
    person(RACES[sx > 0 ? 2 : 0], sx * (STAIR_R + 3.4), 3.4, 0, guardGear);
  }
  stalls.forEach((st, i) => person(keeperOf(i), st.keeper.x, st.keeper.z, st.rot));
  // climbers in twos and threes between the pillars and the Teleporter, turned to one another
  [[36, 11, 3], [144, 12, 2], [216, 11.5, 3], [324, 12, 2], [180, 9, 2]].forEach(([deg, r, n], gi) => {
    const a = (deg * Math.PI) / 180, gx = Math.sin(a) * r, gz = Math.cos(a) * r;
    for (let k = 0; k < n; k++) { const b = (k / n) * Math.PI * 2 + gi; person(RACES[(gi + k * 2) % RACES.length], gx + Math.sin(b) * 0.9, gz + Math.cos(b) * 0.9, b + Math.PI); }
  });

  // the Teleporter's light (not merged: it pulses)
  const sigil = new THREE.Mesh(new THREE.RingGeometry(STAIR_R - 0.5, STAIR_R, 40), setLayer(new THREE.MeshBasicMaterial({ color: '#ffd890', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false }), 2));
  sigil.rotation.x = -Math.PI / 2;
  sigil.position.set(0, 0.1, 0);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe8b0', transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(STAIR_R - 0.3, STAIR_R, HALL_H, 28, 1, true), beamMat);
  beam.position.set(0, HALL_H / 2, 0);
  B.g.add(sigil, beam);
  B.g.position.set(cx, F, cz);
  B.g.name = 'tower-of-ascent';

  const walk = solidFloors(cx, F, cz, P + steps + 2, B.floors, B.ramps);
  const toWorld = (x, z) => ({ x: cx + x, z: cz + z });
  const close = (x, z, p, r) => Math.hypot(x - cx - p.x, z - cz - p.z) < r;
  return {
    group: B.g, solid: B.solids, floorAt: walk.floorAt, blockAt: walk.blockAt, ceilAt: walk.ceilAt, F, x: cx, z: cz,
    door: toWorld(0, P + steps + 3),
    // where the Teleporter sets you down when you come back from a floor: beside it, facing the door
    arrive: { ...toWorld(0, STAIR_R + 2.5), heading: 0 },
    atTeleporter: (x, z) => Math.hypot(x - cx, z - cz) < STAIR_R + 1.2,
    atBoard: (x, z) => close(x, z, { x: BOARD.x, z: BOARD.z - 1.5 }, 2.4),
    stallAt: (x, z) => stalls.find((st) => close(x, z, st.front, 2.6)) || null,
    animate(t) { beamMat.opacity = 0.26 + Math.sin(t * 3) * 0.08; for (const b of people) if (isShown(b)) animateCharacter(b, t, 0); },
  };
}

// `ctx`: { scene, colliders, hud (the element the badge goes in), say(text, kind), onEvent(type, data) }
export function createAscent(ctx) {
  const at = ascentPlace();
  let built = null, badge = null, badgeText = '', inLobby = false;
  const { say, onEvent } = ctx;
  return {
    get built() { return built; },
    // the line under the minimap while you are on a floor ('' takes it away)
    badge(text) {
      if (!badge) {
        badge = document.createElement('div');
        badge.id = 'ascent-badge';
        badge.setAttribute('aria-live', 'polite');
        ctx.hud.append(badge);
      }
      if (text === badgeText) return;
      badgeText = text;
      badge.textContent = text;
      badge.classList.toggle('hidden', !text);
    },
    // build the tower when you come near, take it down when you are far
    update(x, z, dt, t) {
      if (!at) return;
      const d = Math.hypot(x - at.x, z - at.z);
      if (d < BUILD_AT && !built) { built = buildAscent(at); ctx.scene.add(built.group); ctx.colliders.add(built.solid); }
      else if (d > DROP_AT && built) { ctx.scene.remove(built.group); ctx.colliders.remove(built.solid); built = null; }
      if (!built || d > 90) return;
      built.animate(t);
      const now = d < HALL_R;
      if (now && !inLobby) say(`The Lobby of the ${ASCENT_NAME}: stalls round the wall, and the Teleporter in the middle takes you up`, 'area');
      inLobby = now;
    },
    // what the use key does here (see world.js useHere)
    useLabel(x, z) {
      if (!built) return null;
      if (built.atTeleporter(x, z)) return ['Teleporter: choose a floor', () => onEvent?.('ascent')];
      if (built.atBoard(x, z)) return ["Read the Climbers' Board", () => onEvent?.('ascent')];
      const st = built.stallAt(x, z);
      return st ? [st.name, () => onEvent?.('market', st.id)] : null;
    },
  };
}
