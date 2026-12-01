// Designer view of single character parts (horns, crests, stone plates), close up under studio light.
// ?part=horns&lineage=hornblade&stage=4&lod=high
import * as THREE from 'three';
import { LINEAGES } from '../data/lineages.mjs';
import { kagariHornParts, crestParts } from '../characters/parts/horns.js';
import { giantPlateParts } from '../characters/parts/stone.js';

const P = new URLSearchParams(location.search);
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight, false);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
scene.background = new THREE.Color('#141016');
const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 50);
scene.add(new THREE.HemisphereLight('#e8e0ff', '#302018', 0.9));
const key = new THREE.DirectionalLight('#fff4e0', 2.4); key.position.set(1, 2, 2); scene.add(key);
const rim = new THREE.DirectionalLight('#a0c0ff', 1.6); rim.position.set(-2, 1, -2); scene.add(rim);

const race = P.get('race') || 'beastkin';
const ids = P.get('lineage') ? [P.get('lineage')] : Object.keys(LINEAGES[race]);
const stage = Number(P.get('stage') || 3);
const lod = P.get('lod') || 'high';
const r = 0.11;
const row = new THREE.Group();
const grey = new THREE.MeshStandardMaterial({ color: '#8a8078', roughness: 0.8 });
let span = r * 3.2; let lookY = r * 0.7; let camY = r * 0.9;
const readies = [];
if (race === 'giant') {
  const t0 = performance.now();
  // one bone's plates on a plain grey stand-in limb (?bone=forearm|shoulder|shin|spine|...)
  const bone = P.get('bone') || 'forearm';
  const H = 4;
  ids.forEach((id, i) => {
    const L = { id, ...LINEAGES[race][id] };
    const g = new THREE.Group();
    const all = giantPlateParts(L, stage, H, lod);
    readies.push(all.ready);
    const parts = all.filter((p) => p.bone === bone && p.side >= 0);
    const plate = parts[0];
    if (!plate) return;
    const [cu, cv] = plate.geometry.userData.curve;
    const R = 1 / Math.max(cu, 0.5);
    const limb = cv > 1.2 ? new THREE.SphereGeometry(R * 0.985, 64, 48) : new THREE.CylinderGeometry(R * 0.985, R * 0.95, 0.6, 64, 1);
    const stand = new THREE.Mesh(limb, grey);
    stand.position.z = -R;
    g.add(stand);
    for (const part of parts) g.add(new THREE.Mesh(part.geometry, part.material));
    g.position.x = (i - (ids.length - 1) / 2) * 0.42;
    g.position.y = 0;
    g.rotation.y = Number(P.get('turn') || 0.35);
    row.add(g);
  });
  span = 0.42; lookY = 0; camY = 0.05;
  window.__buildMs = performance.now() - t0;
} else ids.forEach((id, i) => {
  const L = { id, ...LINEAGES[race][id] };
  const g = new THREE.Group();
  // a plain grey head so the horns sit where they would
  const head = new THREE.Mesh(new THREE.SphereGeometry(r * 0.9, 48, 32), grey);
  g.add(head);
  for (const part of [...kagariHornParts(L, stage, r, lod), ...crestParts(L, r, lod)]) {
    const m = new THREE.Mesh(part.geometry, part.material);
    m.position.fromArray(part.position);
    m.rotation.fromArray(part.rotation);
    g.add(m);
  }
  g.position.x = (i - (ids.length - 1) / 2) * r * 3.2;
  g.rotation.y = Number(P.get('turn') || 0.6);
  row.add(g);
});
scene.add(row);
const w = ids.length * span;
camera.position.set(0, camY, Math.max(w * (race === 'giant' ? 0.62 : 1.2), span * 1.6));
camera.lookAt(0, lookY, 0);
renderer.render(scene, camera);
let tris = 0;
row.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
const t1 = performance.now();
Promise.all(readies).then(() => {
  renderer.render(scene, camera);
  window.__parts = { tris, buildMs: Math.round(window.__buildMs || 0), paintMs: Math.round(performance.now() - t1) };
});
