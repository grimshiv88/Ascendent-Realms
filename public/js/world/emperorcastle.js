// The Emperors' Castle on Castle Hill in the Central City: a tall keep in three tiers on a great
// stone base, and in front of it a walled forecourt. You come in through the gatehouse (its
// portcullis rises as you come), along a paved walk between banners, up a wide flight of stairs
// with a landing half way, and across the terrace to the great doors, a red carpet under your feet
// the whole way. Two guards stand at the doors: for those who may enter the castle today (see
// mayEnterCastle) they step up and pull the doors open; for anyone else the doors stay shut.
// Everything is solid: the base, the keep, the towers, the walls and the balustrades; the stairs,
// the terrace, the wall-walk and the keep's flat roofs are there to stand on.
// Sizes are in data/citylayout.mjs (CASTLE_PLAN), in the castle's own space: x across, z towards
// the plaza, y up from the hill, turned by `rot` round the castle's spot.
// The four Monster Cities raise the same castle in their own stone and colours (`theme`, from the
// city's style in city.js): horns in place of the gold tips, a horned crest over the doors in place
// of the crown, and their own guards.
import * as THREE from 'three';
import { onLayer } from './depthlayer.js';
import { heightAt } from '../data/world-layout.mjs';
import { CASTLE_PLAN } from '../data/citylayout.mjs';
import { textTexture } from './spawn.js';
import { animateCharacter } from '../characters/model.js';
import { isShown } from '../characters/crowd.js';
import { mergeStillSteps } from './merge.js';
import { GlowLight } from './lightpool.js';

const { base: B, keep: K, court: C, stair: ST } = CASTLE_PLAN;
const P = B.top;                    // the terrace the keep stands on, this high above the hill
const FRONT = K.z + K.d / 2;        // the keep's front face
const TIER1 = 22, TIER2 = 16, TIER3 = 22; // how tall each tier is
const MID = { w: 32, d: 20 }, TOP = { w: 14, d: 14 };
const TOWER_R = 4.5;                // the great towers at the keep's corners
const DOOR = { half: 2.9, h: 6.2, z: FRONT + 0.35, swing: 1.75 }; // two leaves, each `half` wide
const DOOR_SEES = 20;               // the guards start for the doors when you are this near
const DOOR_TIME = 4.5;              // seconds from their posts to the doors standing open
const WALK_PART = 0.4;              // of that: walking to the handles (the rest is the pull)

// the flight of stairs from the terrace down to the forecourt: [{ z0, z1, top }], top to bottom
const STEPS = [];
const TREADS = Math.round(P / ST.rise) - 1, LANDING_AT = Math.ceil(TREADS / 2) + 1; // (the landing: just over half way up)
for (let i = TREADS, z = B.z1; i >= 1; i--) {
  const depth = i === LANDING_AT ? ST.landing : ST.run;
  STEPS.push({ z0: z, z1: z + depth, top: Math.round(i * ST.rise * 100) / 100 });
  z += depth;
}
const STAIR_END = STEPS[STEPS.length - 1].z1;
const LANDING = STEPS[TREADS - LANDING_AT];
// the stone stairs up the inside of the front wall to the wall-walk (on the right, coming in)
const WALL_STAIR = { x0: 9, x1: 21, z0: C.z1 - 2.6, z1: C.z1 - 0.8, n: 14 };

// what you see through the open doors: the great hall, lit warm, its carpet running on between
// two rows of pillars to a bright arch at the far end
function hallTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.fillStyle = '#140c06'; g.fillRect(0, 0, 256, 256);
  const glow = g.createRadialGradient(128, 120, 6, 128, 120, 150);
  glow.addColorStop(0, '#ffcf80'); glow.addColorStop(0.25, '#9a5a22'); glow.addColorStop(1, 'rgba(20, 12, 6, 0)');
  g.fillStyle = glow; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#2a1c10'; g.beginPath(); g.moveTo(0, 256); g.lineTo(104, 150); g.lineTo(152, 150); g.lineTo(256, 256); g.fill(); // the floor
  g.fillStyle = '#8a141c'; g.beginPath(); g.moveTo(84, 256); g.lineTo(120, 150); g.lineTo(136, 150); g.lineTo(172, 256); g.fill(); // the carpet
  g.fillStyle = '#ffe2a8'; g.beginPath(); g.arc(128, 128, 16, Math.PI, 0); g.lineTo(144, 150); g.lineTo(112, 150); g.fill(); // the far arch
  for (let i = 0; i < 4; i++) { // the pillars, nearer ones bigger and darker
    const k = 1 - i / 4, w = 6 + 22 * k, x = 26 + 70 * k, top = 118 - 118 * k, foot = 150 + 106 * k;
    g.fillStyle = `rgb(${40 + i * 22}, ${28 + i * 15}, ${18 + i * 9})`;
    g.fillRect(128 - x - w, top, w, foot - top); g.fillRect(128 + x, top, w, foot - top);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// a stone box whose foot spreads `flare` wider all round (the base's sloping skirt)
function battered(geo, flare) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) p.setXYZ(i, p.getX(i) + Math.sign(p.getX(i)) * flare, p.getY(i), p.getZ(i) + Math.sign(p.getZ(i)) * flare);
  geo.computeVertexNormals();
  return geo;
}

// The Central City's look; a Monster City passes its own (any colour left out is this one)
const EMPERORS = {
  name: "The Emperors' Castle", stone: '#9a9284', wall: '#8a8274', trim: '#6f685c', pale: '#b9ae98', roof: '#3a3e5a',
  gold: '#d9b24a', cloth: '#8a1418', carpet: '#9c1620', glass: '#ffd98a', glow: '#ffb84a', leaf: '#3f6a34',
  horns: false, doorGuards: ['elf', 'beastkin'], gateGuards: ['dwarf', 'elf'], wallGuards: ['elf', 'beastkin'],
};

// kit: { matOf, stoneWallMat, stoneBox, guard(race) } from the city (its shared materials and guards)
// A generator, built a step at a time with the city (see buildCitySteps): it returns
// { group, door: where you go in (world), topAt(x, z), update(t, you, mayEnter) }
export function* buildEmperorsCastle({ spot, rot, cx, cz, solid, kit, theme }) {
  const { matOf, stoneBox } = kit;
  const T = { ...EMPERORS, ...theme };
  const ox = cx + spot.x, oz = cz + spot.z, ground = heightAt(ox, oz);
  const c = Math.cos(rot), s = Math.sin(rot);
  const toWorld = (lx, lz) => ({ x: ox + lx * c + lz * s, z: oz - lx * s + lz * c });
  const toLocal = (x, z) => { const dx = x - ox, dz = z - oz; return { lx: dx * c - dz * s, lz: dx * s + dz * c }; };
  const k = new THREE.Group(), still = new THREE.Group();
  k.add(still);
  k.position.set(spot.x, ground - heightAt(cx, cz), spot.z);
  k.rotation.y = rot;

  const stoneMat = kit.stoneWallMat(T.stone), wallMat = kit.stoneWallMat(T.wall);
  const flagMat = kit.stoneWallMat(T.pale), kerbMat = kit.stoneWallMat(T.trim); // the walk and the stairs: dressed stone, not plain
  const trimMat = matOf(T.trim, 0.95), paleMat = matOf(T.pale, 0.95), roofMat = matOf(T.roof, 0.8);
  const goldMat = matOf(T.gold, 0.35, { metalness: 0.8 }), clothMat = matOf(T.cloth, 0.9), carpetMat = matOf(T.carpet, 1);
  const glassMat = matOf(T.glass, 0.4, { emissive: T.glow, emissiveIntensity: 1.1 });
  const woodMat = matOf('#4a2e1a', 0.8), ironMat = matOf('#2e2c2a', 0.5, { metalness: 0.6 });
  const fireMat = matOf('#ffb040', 0.6, { emissive: '#ff7a1a', emissiveIntensity: 2 });
  const leafMat = matOf(T.leaf, 1), hornMat = matOf(T.horn || '#e8dcc0', 0.6);
  const put = (geo, m, x, y, z, into = still) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); into.add(o); return o; };
  // the tip of a roof at (x, y, z): a gold ball, or on a monster castle a pair of horns curving up
  // and out from it (`size`: about the ball's size)
  const tip = (x, y, z, size) => {
    if (!T.horns) return put(new THREE.SphereGeometry(size, 8, 6), goldMat, x, y, z);
    for (const sx of [-1, 1]) {
      const h = size * 5;
      put(new THREE.ConeGeometry(size * 0.9, h * 0.6, 7), hornMat, x + sx * size * 0.9, y + h * 0.22, z).rotation.z = -sx * 0.55;
      put(new THREE.ConeGeometry(size * 0.55, h * 0.5, 7), hornMat, x + sx * size * 2.1, y + h * 0.62, z).rotation.z = sx * 0.05;
    }
  };
  // solid circles: one, or a row of them from (ax, az) to (bx, bz); y is above the hill
  const stone = (lx, lz, r, y, height) => { const w = toWorld(lx, lz); solid.push({ x: w.x, z: w.z, r, kind: 'wall', y: ground + y, height }); };
  const row = (ax, az, bx, bz, r, y, height) => {
    const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(len / (r * 0.8))); // (close: no body slips in between two)
    for (let i = 0; i <= n; i++) stone(ax + (bx - ax) * i / n, az + (bz - az) * i / n, r, y, height);
  };
  // a block filled solid (for anything coming down from above), and its faces fenced closely
  const block = (w, d, z, y, height, fence) => {
    for (let lx = -w / 2 + 2; lx <= w / 2 - 1.9; lx += (w - 4) / Math.max(1, Math.ceil((w - 4) / 3))) for (let lz = -d / 2 + 2; lz <= d / 2 - 1.9; lz += (d - 4) / Math.max(1, Math.ceil((d - 4) / 3))) stone(lx, z + lz, 2.2, y, height);
    if (!fence) return;
    const x1 = w / 2 - 0.9, z0 = z - d / 2 + 0.9, z1 = z + d / 2 - 0.9;
    row(-x1, z0, x1, z0, 0.9, y, height); row(-x1, z1, x1, z1, 0.9, y, height); row(-x1, z0, -x1, z1, 0.9, y, height); row(x1, z0, x1, z1, 0.9, y, height);
  };

  // ---------- the base: a great stone platform with a sloping foot and a low parapet ----------
  const baseD = B.z1 - B.z0, baseZ = (B.z0 + B.z1) / 2;
  put(battered(stoneBox(B.x * 2, P, baseD), 1), stoneMat, 0, P / 2, baseZ);
  put(new THREE.BoxGeometry(B.x * 2 + 0.5, 0.35, baseD + 0.5), trimMat, 0, P - 0.3, baseZ);
  const parapet = (ax, az, bx, bz) => {
    const len = Math.hypot(bx - ax, bz - az);
    put(new THREE.BoxGeometry(az === bz ? len : 0.45, 0.9, az === bz ? 0.45 : len), stoneMat, (ax + bx) / 2, P + 0.45, (az + bz) / 2);
    put(new THREE.BoxGeometry(az === bz ? len : 0.65, 0.14, az === bz ? 0.65 : len), trimMat, (ax + bx) / 2, P + 0.97, (az + bz) / 2);
    row(ax, az, bx, bz, 0.9, 0, P + 1); // the base's face below and the parapet on top, in one
  };
  const mouth = ST.half + 1; // the stairs come up through the front parapet here
  parapet(-B.x, B.z0, B.x, B.z0); parapet(-B.x, B.z0, -B.x, B.z1); parapet(B.x, B.z0, B.x, B.z1);
  parapet(-B.x, B.z1, -mouth, B.z1); parapet(mouth, B.z1, B.x, B.z1);

  // ---------- the keep: three tiers, each smaller than the one under it ----------
  // one tier: a block w by d from y0 up h, a dark band and battlements round its top, and rows of
  // tall lit windows (none low down in the front of the bottom tier, where the entrance is)
  const tier = (w, d, y0, h, rows, entrance) => {
    put(stoneBox(w, h, d), stoneMat, 0, y0 + h / 2, K.z);
    put(new THREE.BoxGeometry(w + 0.8, 0.9, d + 0.8), trimMat, 0, y0 + h - 0.45, K.z);
    for (let x = -w / 2 + 0.7; x <= w / 2 - 0.6; x += 2.2) for (const z of [-d / 2, d / 2]) put(new THREE.BoxGeometry(1.1, 1.4, 0.8), stoneMat, x, y0 + h + 0.7, K.z + z);
    for (let z = -d / 2 + 0.7; z <= d / 2 - 0.6; z += 2.2) for (const x of [-w / 2, w / 2]) put(new THREE.BoxGeometry(0.8, 1.4, 1.1), stoneMat, x, y0 + h + 0.7, K.z + z);
    for (const y of rows) {
      for (let x = -w / 2 + 3; x <= w / 2 - 3; x += 4) {
        if (!entrance || y > 14 || Math.abs(x) > 11) put(new THREE.BoxGeometry(1.2, 3.2, 0.2), glassMat, x, y0 + y, K.z + d / 2);
        put(new THREE.BoxGeometry(1.2, 3.2, 0.2), glassMat, x, y0 + y, K.z - d / 2);
      }
      for (let z = -d / 2 + 3; z <= d / 2 - 3; z += 4) for (const x of [-w / 2, w / 2]) put(new THREE.BoxGeometry(0.2, 3.2, 1.2), glassMat, x, y0 + y, K.z + z);
    }
  };
  // a round tower with a pointed roof and a gold tip
  const tower = (x, z, r, y0, h, roof) => {
    put(new THREE.CylinderGeometry(r, r * 1.08, h, 16), stoneMat, x, y0 + h / 2, z);
    put(new THREE.CylinderGeometry(r * 1.18, r, 1.2, 16), trimMat, x, y0 + h - 0.6, z);
    put(new THREE.ConeGeometry(r * 1.3, roof, 16), roofMat, x, y0 + h + roof / 2, z);
    tip(x, y0 + h + roof + 0.2, z, r * 0.09 + 0.1);
  };
  const Y2 = P + TIER1, Y3 = Y2 + TIER2, Y4 = Y3 + TIER3;
  tier(K.w, K.d, P, TIER1, [8, 16], true);
  tier(MID.w, MID.d, Y2, TIER2, [5, 11]);
  tier(TOP.w, TOP.d, Y3, TIER3, [5, 11, 17]);
  block(K.w, K.d, K.z, 0, Y2, true); block(MID.w, MID.d, K.z, Y2, TIER2); block(TOP.w, TOP.d, K.z, Y3, TIER3 + 14);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = sx * K.w / 2, z = K.z + sz * K.d / 2;
    tower(x, z, TOWER_R, 0, P + 38, 12); stone(x, z, TOWER_R * 1.08, 0, P + 48);
    tower(sx * MID.w / 2, K.z + sz * MID.d / 2, 2.6, Y2, 22, 7); stone(sx * MID.w / 2, K.z + sz * MID.d / 2, 2.8, Y2, 28);
    tower(sx * TOP.w / 2, K.z + sz * TOP.d / 2, 1.4, Y4 - 9, 11, 4.5); // little look-outs high on the great tower
  }
  // the spire on the great tower
  put(new THREE.ConeGeometry(TOP.w * 0.75, 22, 4), roofMat, 0, Y4 + 11, K.z).rotation.y = Math.PI / 4;
  put(new THREE.CylinderGeometry(0.14, 0.14, 6, 6), goldMat, 0, Y4 + 24.5, K.z);
  tip(0, Y4 + 28, K.z, 0.8);
  // buttresses up the bottom tier's sides and back, and a band of darker stone half way up
  for (let x = -K.w / 2 + 6.5; x <= K.w / 2 - 6; x += 5.5) put(stoneBox(1.4, 17, 1.2), trimMat, x, P + 8.5, K.z - K.d / 2 - 0.6);
  for (let z = -K.d / 2 + 5; z <= K.d / 2 - 4.5; z += 4) for (const sx of [-1, 1]) put(stoneBox(1.2, 17, 1.4), trimMat, sx * (K.w / 2 + 0.6), P + 8.5, K.z + z);
  put(new THREE.BoxGeometry(K.w + 0.5, 0.5, K.d + 0.5), trimMat, 0, P + 12, K.z);

  // ---------- the grand entrance ----------
  // two slim towers either side, an arched doorway of dark stone, a crown over the arch, a
  // balcony above with the castle's name on it, and long banners down the front
  for (const sx of [-1, 1]) {
    tower(sx * 7.6, FRONT + 0.4, 2.6, P, 19, 7); stone(sx * 7.6, FRONT + 0.4, 2.8, P, 26);
    put(stoneBox(1.3, DOOR.h + 0.3, 1.5), trimMat, sx * (DOOR.half + 0.75), P + (DOOR.h + 0.3) / 2, FRONT + 0.6);
    stone(sx * (DOOR.half + 0.75), FRONT + 0.6, 0.8, P, DOOR.h);
    put(new THREE.BoxGeometry(1.7, 0.45, 1.9), stoneMat, sx * (DOOR.half + 0.75), P + DOOR.h + 0.3, FRONT + 0.6);
    put(new THREE.BoxGeometry(2.2, 13, 0.1), clothMat, sx * 14, P + 12.5, FRONT + 0.16);
    put(new THREE.BoxGeometry(2.6, 0.3, 0.3), goldMat, sx * 14, P + 19.1, FRONT + 0.2);
    put(new THREE.BoxGeometry(2.2, 0.25, 0.14), goldMat, sx * 14, P + 6.1, FRONT + 0.16);
  }
  const arch = put(new THREE.TorusGeometry(DOOR.half + 0.55, 0.75, 8, 20, Math.PI), trimMat, 0, P + DOOR.h, FRONT + 0.5);
  arch.scale.z = 1.3;
  put(new THREE.CircleGeometry(DOOR.half, 20, 0, Math.PI), woodMat, 0, P + DOOR.h, DOOR.z - 0.05);
  for (const r of [1.1, 2.0]) put(new THREE.TorusGeometry(r, 0.07, 6, 18, Math.PI), goldMat, 0, P + DOOR.h, DOOR.z);
  put(new THREE.BoxGeometry(DOOR.half * 2, 0.3, 0.5), goldMat, 0, P + DOOR.h, DOOR.z);
  // (the hall seen through the open doors is a picture: going in takes you to the real one)
  const hall = new THREE.Mesh(new THREE.PlaneGeometry(DOOR.half * 2, DOOR.h), new THREE.MeshBasicMaterial({ map: hallTexture() }));
  hall.position.set(0, P + DOOR.h / 2, FRONT + 0.06);
  k.add(hall);
  // a gold crown on the keystone (on a monster castle: a horned crest, a great pair of horns)
  const KEY = P + DOOR.h + DOOR.half + 1.5;
  if (!T.horns) {
    put(new THREE.CylinderGeometry(0.62, 0.55, 0.45, 10), goldMat, 0, KEY, FRONT + 1.2);
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.5; put(new THREE.ConeGeometry(0.13, 0.5, 6), goldMat, Math.sin(a) * 0.6, KEY + 0.45, FRONT + 1.2 + Math.cos(a) * 0.6 - 0.3); }
  } else {
    put(new THREE.CylinderGeometry(0.75, 0.6, 0.9, 6), goldMat, 0, KEY, FRONT + 1.2).rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) {
      put(new THREE.ConeGeometry(0.34, 2.2, 8), hornMat, sx * 1.3, KEY + 0.35, FRONT + 1.3).rotation.z = -sx * 1.15;
      put(new THREE.ConeGeometry(0.2, 1.4, 8), hornMat, sx * 2.25, KEY + 1.25, FRONT + 1.3).rotation.z = -sx * 0.2;
    }
  }
  // the balcony between the entrance towers
  const BALC = P + DOOR.h + DOOR.half + 2.6;
  put(stoneBox(10, 0.5, 2.4), trimMat, 0, BALC, FRONT + 1.2);
  put(stoneBox(10, 1.1, 0.35), stoneMat, 0, BALC + 0.8, FRONT + 2.2);
  put(new THREE.BoxGeometry(2.4, 4.2, 0.2), glassMat, 0, BALC + 2.4, FRONT + 0.02);
  for (const sx of [-3.4, 3.4]) put(stoneBox(0.9, 1.6, 2.2), trimMat, sx, BALC - 1, FRONT + 1.1); // its brackets
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.2), new THREE.MeshBasicMaterial({ map: textTexture(T.name), transparent: true }));
  sign.position.set(0, BALC + 0.8, FRONT + 2.4);
  k.add(sign);

  // ---------- the red carpet, from the gate up the stairs to the doors ----------
  // laid `top` high from z0 to z1 (over a step: down its front as well), with a gold edge
  const carpet = (z0, z1, top, y0 = 0) => {
    put(new THREE.BoxGeometry(3.4, top - y0 + 0.03, z1 - z0), onLayer(carpetMat, 2), 0, (top + y0) / 2 + 0.015, (z0 + z1) / 2 + 0.03);
    for (const sx of [-1, 1]) put(new THREE.BoxGeometry(0.16, top - y0 + 0.04, z1 - z0), onLayer(goldMat, 3), sx * 1.62, (top + y0) / 2 + 0.02, (z0 + z1) / 2 + 0.035);
  };
  carpet(FRONT + 0.1, B.z1, P, P - 0.1);

  // ---------- the stairs: wide stone steps with a landing, between solid balustrades ----------
  for (const q of STEPS) {
    const depth = q.z1 - q.z0, zc = (q.z0 + q.z1) / 2;
    put(stoneBox(ST.half * 2, q.top, depth), flagMat, 0, q.top / 2, zc).userData.camSolid = true; // (the camera never goes into the stairs)
    carpet(q.z0, q.z1, q.top);
    for (const sx of [-1, 1]) {
      put(stoneBox(0.7, q.top + 1.05, depth), stoneMat, sx * (ST.half + 0.35), (q.top + 1.05) / 2, zc).userData.camSolid = true;
      put(new THREE.BoxGeometry(0.9, 0.14, depth), trimMat, sx * (ST.half + 0.35), q.top + 1.12, zc);
      row(sx * (ST.half + 0.35), q.z0 + 0.25, sx * (ST.half + 0.35), q.z1 - 0.25, 0.45, 0, q.top + 1);
    }
  }
  // a plinth with a fire bowl at the head and the foot of the stairs, and a stone ball at the landing
  const plinth = (x, z, y0, fire) => {
    put(stoneBox(1.3, y0 + 1.7, 1.3), stoneMat, x, (y0 + 1.7) / 2, z); // (dressed stone like the balustrades, not a plain block)
    stone(x, z, 0.8, 0, y0 + 1.7);
    if (!fire) { put(new THREE.SphereGeometry(0.55, 12, 8), paleMat, x, y0 + 2.2, z); return; }
    put(new THREE.CylinderGeometry(0.6, 0.3, 0.5, 10), ironMat, x, y0 + 1.95, z);
    put(new THREE.ConeGeometry(0.4, 1, 7), fireMat, x, y0 + 2.6, z);
    const glow = new GlowLight('#ff9a3a', 7, 14, 1.6);
    glow.position.set(x, y0 + 2.8, z);
    k.add(glow);
  };
  for (const sx of [-1, 1]) {
    plinth(sx * (ST.half + 0.35), B.z1 + 0.1, P, true);
    plinth(sx * (ST.half + 0.35), (LANDING.z0 + LANDING.z1) / 2, LANDING.top, false);
    plinth(sx * (ST.half + 0.35), STAIR_END + 0.4, 0, true);
  }

  // ---------- the forecourt: the paved walk from the gate, banners, clipped trees ----------
  // (the walk stands a clear hand's breadth proud of the plaza's cobbles: laid almost level with
  // them, the two floors showed through each other as you turned)
  // laid in dressed flagstones from z0 to z1, with a kerb of darker stone down both sides (and
  // across the end, `end`)
  const walk = (z0, z1, end) => {
    put(stoneBox(9, 0.14, z1 - z0), flagMat, 0, 0.07, (z0 + z1) / 2);
    for (const sx of [-1, 1]) put(stoneBox(0.5, 0.17, z1 - z0), kerbMat, sx * 4.5, 0.085, (z0 + z1) / 2);
    if (end) put(stoneBox(8.5, 0.17, 0.5), kerbMat, 0, 0.085, end > 0 ? z1 - 0.22 : z0 + 0.22); // (its face a hair past the flags', not in their plane)
  };
  walk(STAIR_END, C.z1 + 0.8);
  carpet(STAIR_END, C.z1 + 1.6, 0.18, 0.04);
  for (const sx of [-1, 1]) {
    for (const z of [STAIR_END + 2.6, C.z1 - 2.2]) {
      put(new THREE.CylinderGeometry(0.09, 0.12, 6.4, 8), ironMat, sx * 5.4, 3.2, z);
      put(new THREE.BoxGeometry(1.5, 0.1, 0.1), ironMat, sx * 5.4, 6.1, z);
      put(new THREE.BoxGeometry(1.3, 3.6, 0.06), clothMat, sx * 5.4, 4.25, z);
      put(new THREE.BoxGeometry(1.3, 0.2, 0.08), goldMat, sx * 5.4, 2.5, z);
      put(new THREE.SphereGeometry(0.16, 8, 6), goldMat, sx * 5.4, 6.5, z);
      stone(sx * 5.4, z, 0.3, 0, 6);
    }
    for (const [x, z] of [[11, STAIR_END - 5], [11, C.z1 - 3.4], [19, B.z1 + 4]]) {
      put(stoneBox(1.6, 0.8, 1.6), trimMat, sx * x, 0.4, z);
      put(new THREE.ConeGeometry(1, 3.4, 10), leafMat, sx * x, 2.5, z);
      stone(sx * x, z, 1, 0, 3.6);
    }
  }
  // outside the gate, the walk runs on a little way into the plaza
  walk(C.z1 + 1.1, C.z1 + 8.1, 1);

  // ---------- the forecourt's wall, its gatehouse and corner towers ----------
  const h = C.wall, gate = C.gate;
  // a stretch of wall with merlons along its outer edge to shoot from behind
  const wallRun = (ax, az, bx, bz, outX, outZ) => {
    const len = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / len, uz = (bz - az) / len;
    const w = put(stoneBox(len, h, 1.6), wallMat, (ax + bx) / 2, h / 2, (az + bz) / 2);
    w.rotation.y = Math.atan2(-uz, ux);
    for (let t = 0.6; t < len; t += 1.8) put(new THREE.BoxGeometry(0.9, 1, 0.4), wallMat, ax + ux * t + outX * 0.6, h + 0.5, az + uz * t + outZ * 0.6).rotation.y = w.rotation.y;
    row(ax, az, bx, bz, 1, 0, h);
  };
  wallRun(-C.x, B.z1, -C.x, C.z1, -1, 0);
  wallRun(C.x, B.z1, C.x, C.z1, 1, 0);
  wallRun(-C.x, C.z1, -gate - 1.8, C.z1, 0, 1);
  wallRun(gate + 1.8, C.z1, C.x, C.z1, 0, 1);
  // the gatehouse: two square towers with pointed roofs, the walk over the gate between them
  put(stoneBox(gate * 2, 1.4, 2), wallMat, 0, h - 0.7, C.z1);
  row(-gate + 0.6, C.z1, gate - 0.6, C.z1, 1, h - 1.4, 1.4); // (solid: you walk under it or along the top, never inside it)
  put(stoneBox(gate * 2 + 0.4, 1.6, 0.7), trimMat, 0, h + 1.4, C.z1 + 1.1);
  for (const sx of [-1, 1]) {
    put(stoneBox(2.2, h + 4.5, 3.2), wallMat, sx * (gate + 1.1), (h + 4.5) / 2, C.z1);
    put(new THREE.BoxGeometry(2.6, 0.6, 3.6), trimMat, sx * (gate + 1.1), h + 4.4, C.z1);
    const cap = put(new THREE.ConeGeometry(2.3, 3.4, 4), roofMat, sx * (gate + 1.1), h + 6.4, C.z1);
    cap.rotation.y = Math.PI / 4;
    tip(sx * (gate + 1.1), h + 8.2, C.z1, 0.22);
    put(new THREE.BoxGeometry(1.2, 4.4, 0.08), clothMat, sx * (gate + 1.1), h + 1.2, C.z1 + 1.66);
    row(sx * (gate + 1.1), C.z1 - 0.9, sx * (gate + 1.1), C.z1 + 0.9, 1.15, 0, h + 4.5);
    tower(sx * C.x, C.z1, 2.5, 0, h + 3, 3.4); stone(sx * C.x, C.z1, 2.7, 0, h + 3);
  }
  // the portcullis: iron bars that rise into the arch while anyone is near the gate
  const port = new THREE.Group();
  port.userData.moves = true;
  for (let x = -gate + 0.3; x <= gate - 0.2; x += 0.55) put(new THREE.BoxGeometry(0.1, h - 1.4, 0.1), ironMat, x, (h - 1.4) / 2, 0, port);
  for (const y of [1, 2.4, 3.8]) put(new THREE.BoxGeometry(gate * 2, 0.1, 0.1), ironMat, 0, y, 0, port);
  port.position.set(0, 0, C.z1 + 0.6);
  still.add(port);
  // the stairs to the wall-walk
  const WS = WALL_STAIR;
  for (let i = 0; i < WS.n; i++) {
    const top = h * (i + 1) / WS.n, w = (WS.x1 - WS.x0) / WS.n;
    put(stoneBox(w, top, WS.z1 - WS.z0), wallMat, WS.x0 + (i + 0.5) * w, top / 2, (WS.z0 + WS.z1) / 2).userData.camSolid = true; // (the wall's own stone: in plain trim it looked like a block left unfinished)
    // its open side is a wall as high as each step: you go up from its foot, never into its side
    for (const f of [0.25, 0.75]) stone(WS.x0 + (i + f) * w, WS.z0 + 0.3, 0.38, 0, top);
  }

  // ---------- the great doors and the two guards who open them ----------
  // each leaf hangs on a hinge at the doorway's side and is pulled outwards; `open` runs from 0
  // (the guards at their posts, the doors shut) to 1 (the doors wide, a guard holding each)
  const guards = [];
  const doormen = [-1, 1].map((sx) => {
    const hinge = new THREE.Group();
    hinge.userData.moves = true;
    hinge.position.set(sx * DOOR.half, P, DOOR.z);
    put(new THREE.BoxGeometry(DOOR.half, DOOR.h, 0.24), woodMat, -sx * DOOR.half / 2, DOOR.h / 2, 0, hinge);
    for (const y of [0.9, DOOR.h / 2, DOOR.h - 0.9]) put(new THREE.BoxGeometry(DOOR.half - 0.2, 0.24, 0.3), ironMat, -sx * DOOR.half / 2, y, 0, hinge);
    put(new THREE.BoxGeometry(0.14, DOOR.h, 0.3), goldMat, -sx * (DOOR.half - 0.07), DOOR.h / 2, 0, hinge);
    put(new THREE.TorusGeometry(0.22, 0.045, 6, 12), goldMat, -sx * (DOOR.half - 0.55), 2.5, 0.2, hinge);
    still.add(hinge);
    const body = kit.guard(T.doorGuards[sx < 0 ? 0 : 1]);
    k.add(body);
    return { sx, hinge, body, face: 0, x: 0, z: 0 };
  });
  const POST = { x: DOOR.half + 1.3, z: DOOR.z + 1.5 }; // where a door guard stands (mirrored for the other)
  // where a door guard is and which way they look, `open` of the way through
  function poseDoorman(d, open, dt, t) {
    const pull = Math.max(0, (open - WALK_PART) / (1 - WALK_PART));
    const a = (pull * pull * (3 - 2 * pull)) * DOOR.swing; // the leaf's angle (eased at both ends)
    d.hinge.rotation.y = d.sx * a;
    // holding the leaf: a little in from its edge, on its outer face
    const hx = d.sx * (DOOR.half - 2.2 * Math.cos(a) + 0.6 * Math.sin(a)), hz = DOOR.z + 2.2 * Math.sin(a) + 0.6 * Math.cos(a);
    const walk = Math.min(1, open / WALK_PART);
    const x = d.sx * POST.x + (hx - d.sx * POST.x) * walk, z = POST.z + (hz - POST.z) * walk;
    const moved = Math.hypot(x - d.x, z - d.z);
    // looking where they walk; at the leaf while they pull; out over the stairs at their post
    const want = open <= 0 ? 0 : walk < 1 ? (moved > 1e-4 ? Math.atan2(x - d.x, z - d.z) : d.face) : Math.atan2(-d.sx * Math.sin(a), -Math.cos(a));
    d.face += Math.atan2(Math.sin(want - d.face), Math.cos(want - d.face)) * Math.min(1, dt * 8);
    d.x = x; d.z = z;
    d.body.position.set(x, P, z);
    d.body.rotation.y = d.face;
    if (isShown(d.body)) animateCharacter(d.body, t, dt > 0 && moved / dt > 0.3 ? 1 : 0);
  }
  // the other guards: two at the gate and two archers on the wall
  const guard = (lx, lz, y, face, race) => {
    const b = kit.guard(race);
    b.position.set(lx, y, lz); b.rotation.y = face;
    k.add(b); guards.push(b);
    if (!y) stone(lx, lz, 0.6, 0, 2);
  };
  guard(-gate - 0.9, C.z1 + 2.9, 0, 0, T.gateGuards[0]); guard(gate + 0.9, C.z1 + 2.9, 0, 0, T.gateGuards[1]); // (clear of the gate towers)
  guard(-14, C.z1, h, 0, T.wallGuards[0]); guard(14, C.z1, h, 0, T.wallGuards[1]);

  yield;
  yield* mergeStillSteps(still);

  // what you stand on: the wall-walk and its stairs, the great stairs, the terrace, the keep's roofs
  const onWall = (lx, lz) => Math.abs(lz - C.z1) < 0.8 && Math.abs(lx) < C.x + 0.8 || Math.abs(Math.abs(lx) - C.x) < 0.8 && lz > B.z1 && lz < C.z1 + 0.8;
  const within = (lx, lz, box) => Math.abs(lx) < box.w / 2 && Math.abs(lz - K.z) < box.d / 2;
  let open = 0, lift = 0, last = null;
  const door = toWorld(0, DOOR.z + 1.4), gateAt = toWorld(0, C.z1);
  doormen.forEach((d) => { d.x = d.sx * POST.x; d.z = POST.z; });
  return {
    group: k,
    door,
    topAt(x, z) {
      const { lx, lz } = toLocal(x, z);
      if (Math.abs(lx) > C.x + 1 || lz < B.z0 || lz > C.z1 + 1) return undefined;
      if (lz > B.z1) {
        if (onWall(lx, lz)) return ground + h;
        if (lx > WS.x0 && lx < WS.x1 && lz > WS.z0 && lz < WS.z1) return ground + h * Math.min(WS.n, Math.floor((lx - WS.x0) / (WS.x1 - WS.x0) * WS.n) + 1) / WS.n;
        if (Math.abs(lx) < ST.half && lz <= STAIR_END) return ground + STEPS.find((q) => lz <= q.z1).top;
        return undefined;
      }
      if (Math.abs(lx) > B.x) return undefined;
      if (within(lx, lz, TOP)) return undefined; // (under the spire)
      return ground + (within(lx, lz, MID) ? Y3 : within(lx, lz, K) ? Y2 : P);
    },
    // mayEnter: you are one of those the castle lets in today, so the guards open the doors for you
    update(t, you, mayEnter) {
      const dt = last === null ? 0 : Math.min(0.1, Math.max(0, t - last));
      last = t;
      for (const b of guards) if (isShown(b)) animateCharacter(b, t, 0);
      const nearGate = you && Math.hypot(you.x - gateAt.x, you.z - gateAt.z) < 10;
      lift += ((nearGate ? h - 1.6 : 0) - lift) * Math.min(1, dt * 3);
      port.position.y = lift;
      const want = you && mayEnter && Math.hypot(you.x - door.x, you.z - door.z) < DOOR_SEES ? 1 : 0;
      open = Math.max(0, Math.min(1, open + (want ? dt : -dt) / DOOR_TIME));
      for (const d of doormen) poseDoorman(d, open, dt, t);
    },
  };
}
