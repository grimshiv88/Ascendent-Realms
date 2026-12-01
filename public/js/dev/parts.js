// Designer view of single character parts (horns, crests, stone plates), close up under studio light.
// ?part=horns&lineage=hornblade&stage=4&lod=high
import * as THREE from 'three';
import { LINEAGES } from '../data/lineages.mjs';
import { kagariHornParts, crestParts } from '../characters/parts/horns.js';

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
ids.forEach((id, i) => {
  const L = { id, ...LINEAGES[race][id] };
  const g = new THREE.Group();
  // a plain grey head so the horns sit where they would
  const head = new THREE.Mesh(new THREE.SphereGeometry(r * 0.9, 48, 32), new THREE.MeshStandardMaterial({ color: '#8a8078', roughness: 0.8 }));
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
const w = ids.length * r * 3.2;
camera.position.set(0, r * 0.9, Math.max(w * 1.2, r * 5));
camera.lookAt(0, r * 0.7, 0);
renderer.render(scene, camera);
let tris = 0;
row.traverse((o) => { if (o.isMesh) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; });
window.__parts = { tris };
