// A portal stone: a ring of standing stones around a swirling disc of light, raised on a round dais
import * as THREE from 'three';
import { setLayer } from './depthlayer.js';
import { GlowLight } from './lightpool.js';
import { heightAt } from '../data/world-layout.mjs';
import { PORTAL_HALL } from '../data/portals.mjs';
import { ITEMS } from '../data/items.mjs';
import { buildCharacter, animateCharacter } from '../characters/model.js';
import { joinCrowd, bakeCharacter } from '../characters/crowd.js';
import { wearGear } from '../characters/gear.js';
import { stoneWallMat, stoneBox } from './city.js';

// Each portal stands inside a closed hall of the land's own stone with one door (facing south): a
// buttress with a glowing crystal at each corner, a stepped roof open over the beam of light, and
// two guards outside the door. The guards are of the land's own people.
const HALL = PORTAL_HALL; // half the hall's width
const HALL_H = 6.5;
const GUARDS = {
  heart: [['dwarf', 'elf'], { weapon: 'iron_spear', head: 'knight_helm', body: 'knight_plate' }],
  peaks: [['dragonewt', 'dragonewt'], { weapon: 'wyrm_glaive', head: 'horned_helm', body: 'drake_plate' }],
  warrens: [['goblin', 'goblin'], { weapon: 'tusk_spear', head: 'bone_mask', body: 'scale_mail' }],
  fae: [['fairy', 'fairy'], { weapon: 'spirit_totem', head: 'warlord_crown', body: 'shaman_mantle' }],
  mire: [['lizardman', 'naga'], { weapon: 'tusk_spear', head: 'horned_helm', body: 'scale_mail' }],
};
// the stone each land builds its halls of
const HALL_STONE = { heart: '#8a8478', peaks: '#4a4446', warrens: '#8a7258', fae: '#cfc8de', mire: '#7a8468', frost: '#bcd0dc', sun: '#c8a26a' };
const trimMat = new THREE.MeshStandardMaterial({ color: '#4a4458', roughness: 0.8 });
const roofMat = new THREE.MeshStandardMaterial({ color: '#3a3448', roughness: 0.85 });
const lampMat = new THREE.MeshStandardMaterial({ color: '#d8c0ff', emissive: '#a77bff', emissiveIntensity: 1.4 });

const stoneMat = new THREE.MeshStandardMaterial({ color: '#7d7a72', roughness: 0.92 });
const runeMat = new THREE.MeshStandardMaterial({ color: '#2a1d4a', emissive: '#9a6bff', emissiveIntensity: 1.6 });

function swirlTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.35, 'rgba(190,150,255,0.9)'); grad.addColorStop(1, 'rgba(90,40,200,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    for (let a = 0; a < 7; a += 0.1) { const r = a * 8; const x = 64 + Math.cos(a + i * Math.PI / 2) * r, y = 64 + Math.sin(a + i * Math.PI / 2) * r; a ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  return new THREE.CanvasTexture(c);
}
let swirl = null;

export function buildPortal(p) {
  const group = new THREE.Group();
  const y = heightAt(p.x, p.z);
  group.position.set(p.x, y, p.z);
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.6, 24), stoneMat);
  dais.position.y = -0.15;
  group.add(dais);
  const solid = [];
  const put = (lx, lz, r, height = HALL_H) => solid.push({ x: p.x + lx, z: p.z + lz, r, kind: 'wall', height, y });
  // six standing stones, each with a glowing rune (solid: you walk round them, not through)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const st = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.2, 0.7), stoneMat);
    st.position.set(Math.cos(a) * 3.6, 1.9, Math.sin(a) * 3.6);
    st.rotation.y = -a; // its local +x now points away from the middle
    group.add(st);
    put(Math.cos(a) * 3.6, Math.sin(a) * 3.6, 0.45, 3.5);
    const rune = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.6), runeMat);
    rune.position.set(-0.26, 0.3, 0);
    rune.rotation.y = -Math.PI / 2; // facing the middle
    st.add(rune);
  }
  // a swirling pool of light on the dais, and a column of light rising from it
  swirl ||= swirlTexture();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(2.6, 40), setLayer(new THREE.MeshBasicMaterial({ map: swirl, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 3));
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.18;
  group.add(disc);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 7, 24, 1, true), new THREE.MeshBasicMaterial({ color: '#9a6bff', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  beam.position.y = 3.9;
  group.add(beam);
  const light = new GlowLight('#a77bff', 6, 14, 1.6);
  light.position.y = 2.2;
  group.add(light);

  // the hall: four walls (a doorway in the south one), a roof with an opening over the beam
  const hallMat = stoneWallMat(HALL_STONE[p.region] || HALL_STONE.heart), floorMat = stoneWallMat('#76726a');
  // a block of the hall, w by h by d, its foot at (x, y, z)
  const block = (mat, w, h, d, x, y, z) => { const m = new THREE.Mesh(mat.map ? stoneBox(w, h, d) : new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; group.add(m); return m; };
  const wall = (w, d, x, z) => { const m = new THREE.Mesh(stoneBox(w, HALL_H, d), hallMat); m.position.set(x, HALL_H / 2 - 0.2, z); m.castShadow = true; m.receiveShadow = true; group.add(m); };
  const door = 1.8; // half the doorway's width
  wall(HALL * 2 + 0.8, 0.8, 0, -HALL); wall(0.8, HALL * 2, -HALL, 0); wall(0.8, HALL * 2, HALL, 0);
  wall(HALL - door, 0.8, -(HALL + door) / 2, HALL); wall(HALL - door, 0.8, (HALL + door) / 2, HALL);
  // a floor of stone flags from wall to wall, out through the doorway to a doorstep (the ground
  // under the hall is levelled, see data/portals.mjs; before, bare grass showed round the dais)
  block(floorMat, HALL * 2, 0.4, HALL * 2, 0, -0.37, 0).castShadow = false;
  block(floorMat, door * 2 + 1.4, 0.4, 1.6, 0, -0.37, HALL + 0.8).castShadow = false;
  block(hallMat, door * 2, HALL_H - 3.4, 0.8, 0, 3.2, HALL);
  // the doorway's frame, with a strip of runes glowing over it
  for (const sx of [-1, 1]) block(trimMat, 0.7, 4, 1.2, sx * (door + 0.35), -0.2, HALL + 0.1);
  block(trimMat, door * 2 + 2, 0.6, 1.3, 0, 3.6, HALL + 0.1);
  block(runeMat, door * 2, 0.22, 0.1, 0, 4.4, HALL + 0.42);
  // a buttress at each corner, with a crystal burning on top, and a dark band under the roof
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    block(hallMat, 1.9, HALL_H + 1.6, 1.9, sx * HALL, -0.2, sz * HALL);
    block(trimMat, 2.3, 0.4, 2.3, sx * HALL, HALL_H + 1.4, sz * HALL);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), lampMat);
    crystal.scale.y = 1.7; crystal.position.set(sx * HALL, HALL_H + 2.9, sz * HALL);
    group.add(crystal);
    put(sx * HALL, sz * HALL, 1.2, HALL_H + 2);
  }
  for (const s of [-1, 1]) { block(trimMat, HALL * 2, 0.5, 1, 0, HALL_H - 1.1, s * HALL); block(trimMat, 1, 0.5, HALL * 2, s * HALL, HALL_H - 1.1, 0); }
  for (let t = -HALL; t <= HALL; t += 1.2) {
    put(t, -HALL, 0.6); put(-HALL, t, 0.6); put(HALL, t, 0.6);
    if (Math.abs(t) > door + 0.3) put(t, HALL, 0.6);
  }
  const hole = 2.4;
  for (const [w, d, x, z] of [[HALL * 2 + 1.6, HALL - hole, 0, -(HALL + hole) / 2], [HALL * 2 + 1.6, HALL - hole, 0, (HALL + hole) / 2], [HALL - hole, hole * 2, -(HALL + hole) / 2, 0], [HALL - hole, hole * 2, (HALL + hole) / 2, 0]]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w, 0.5, d + 0.8), roofMat);
    roof.position.set(x, HALL_H - 0.2, z); roof.castShadow = true;
    group.add(roof);
  }
  // the roof steps up to a stone crown round the opening
  for (const [w, d, x, z] of [[hole * 2 + 3.6, 1.8, 0, -hole - 0.9], [hole * 2 + 3.6, 1.8, 0, hole + 0.9], [1.8, hole * 2, -hole - 0.9, 0], [1.8, hole * 2, hole + 0.9, 0]]) {
    block(roofMat, w + 2.4, 0.6, d + (w > d ? 2.4 : 0), x * 1.35, HALL_H + 0.05, z * 1.35);
    block(hallMat, w, 1.3, d, x, HALL_H + 0.65, z);
    block(trimMat, w + 0.5, 0.35, d + (w > d ? 0.5 : 0), x, HALL_H + 1.95, z);
  }
  // lamps on the inside walls, and a name over the door
  for (const [lx, lz] of [[-HALL + 0.5, -3], [HALL - 0.5, -3], [-HALL + 0.5, 3], [HALL - 0.5, 3]]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.35, 0.25), lampMat);
    l.position.set(lx, 2.6, lz);
    group.add(l);
  }
  // the castle's private portal says so over its door
  if (p.private) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#2a1d10'; g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#d8b060'; g.lineWidth = 8; g.strokeRect(6, 6, 500, 116);
    g.fillStyle = '#f2d890'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold 46px Georgia, serif'; g.fillText('PRIVATE', 256, 48);
    g.font = '26px Georgia, serif'; g.fillText('The Castle\'s own portal', 256, 96);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.8), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }));
    sign.position.set(0, 4.6, HALL + 0.42);
    group.add(sign);
  }
  const inLight = new GlowLight('#e0d0ff', 5, 16, 1.4);
  inLight.position.set(0, 4.5, 0);
  group.add(inLight);
  // two guards outside the door, of the land's own people
  const [races, gear] = GUARDS[p.region] || GUARDS.heart;
  const guardGear = Object.fromEntries(Object.entries(gear).filter(([, id]) => ITEMS[id]).map(([k, id]) => [k, ITEMS[id]]));
  const guards = [-1, 1].map((side, i) => {
    const b = buildCharacter({ race: races[i], form: 'humanoid', look: {} });
    wearGear(b, guardGear);
    joinCrowd(bakeCharacter(b));
    b.position.set(side * (door + 1.2), heightAt(p.x + side * (door + 1.2), p.z + HALL + 1.4) - y, HALL + 1.4);
    group.add(b);
    put(side * (door + 1.2), HALL + 1.4, 0.6, 2);
    return b;
  });
  return {
    group,
    solid,
    update(t) {
      for (const b of guards) animateCharacter(b, t, 0);
      disc.rotation.z = t * 1.4;
      beam.material.opacity = 0.13 + Math.sin(t * 2.2) * 0.04;
      light.intensity = 6 + Math.sin(t * 3) * 1.5;
    },
  };
}
