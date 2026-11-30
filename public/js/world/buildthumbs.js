// Small pictures of ready buildings and walls for the Builder View's cards. Each is drawn once with
// one shared little renderer, then kept as an image, so opening a section again costs nothing.
import * as THREE from 'three';
import { placeBuilding, shapedWall, BUILDINGS } from '../data/building.mjs';
import { buildPieces } from './buildings.js';

const W = 192, H = 128;
const pics = new Map();
let kit = null;

function setup() {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight('#fff6e0', '#5a5040', 1.6));
  const sun = new THREE.DirectionalLight('#fff0d0', 2.2);
  sun.position.set(1, 2, 1.4);
  scene.add(sun);
  return { renderer, scene, camera: new THREE.PerspectiveCamera(30, W / H, 0.1, 2000) };
}

// a picture of these pieces (built on flat ground at height 0), fitted to the frame
function picture(pieces) {
  try {
    kit ||= setup();
  } catch { return ''; } // no WebGL: the cards show just their names
  const { renderer, scene, camera } = kit;
  const g = buildPieces(pieces, () => 0);
  scene.add(g);
  const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3());
  const r = Math.max(4, box.getSize(new THREE.Vector3()).length() / 2);
  const dist = r / Math.sin(THREE.MathUtils.degToRad(15)) * 0.82;
  camera.position.set(c.x + dist * 0.62, c.y + dist * 0.5, c.z + dist * 0.6);
  camera.lookAt(c);
  camera.near = dist / 20; camera.far = dist * 4;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
  scene.remove(g);
  return renderer.domElement.toDataURL('image/png');
}

const once = (key, pieces) => {
  if (!pics.has(key)) pics.set(key, picture(pieces()));
  return pics.get(key);
};

// a ready building at its usual size, in its first material
export const buildingPic = (type) => once(`b:${type}`, () => placeBuilding(type, 0, 0, 0, BUILDINGS[type].def, BUILDINGS[type].mats[0]));
// a little square of a wall style; with `round`, a hexagon of castle wall (the walls round a city)
export const wallPic = (style, round = false) => once(`w:${style}:${round}`, () => shapedWall(round
  ? { kind: 'hexagon', style, a: { u: 8, v: 8 }, b: { u: 8, v: 1 } }
  : { kind: 'square', style, a: { u: 0, v: 0 }, b: { u: 4, v: 4 } }).flatMap((c) => c.pieces));
