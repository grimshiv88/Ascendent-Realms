// A lit showcase scene for viewing characters (gallery and character creation).
import * as THREE from 'three';
import { lightPool } from '../world/lightpool.js';

// `portrait`: a character shown in a window (Bag, Status): no wide floor running off to a horizon,
// only a soft shadow under the feet, and a front light so the face and gear read clearly.
export function makeStage(canvas, { portrait = false } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 200);
  lightPool(scene, camera, 2); // (a fairy's glow: see world/lightpool.js)

  scene.add(new THREE.HemisphereLight('#fff1d6', '#2a2016', 1.1));
  const key = new THREE.DirectionalLight('#ffe2b0', 2.4);
  key.position.set(4, 8, 6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -15; key.shadow.camera.right = 15;
  key.shadow.camera.top = 15; key.shadow.camera.bottom = -15;
  scene.add(key);
  const rim = new THREE.DirectionalLight('#8fb6ff', 1.2);
  rim.position.set(-5, 4, -6);
  scene.add(rim);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(30, 64),
    new THREE.MeshStandardMaterial({ color: '#2a2114', roughness: 0.95 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  if (portrait) {
    floor.visible = false;
    const shade = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.ShadowMaterial({ opacity: 0.5 }));
    shade.rotation.x = -Math.PI / 2;
    shade.receiveShadow = true;
    shade.name = 'shade';
    scene.add(shade);
    const front = new THREE.DirectionalLight('#fff4e0', 1.3);
    front.position.set(0.5, 3, 8);
    scene.add(front);
  }

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  // Point the camera so the whole of `obj` stays in view as it turns round on the spot (tall bodies,
  // long dragons and wide wings alike), and size the shadow under it. Call after resize().
  function frame(obj, margin = 1.16) {
    const box = new THREE.Box3().setFromObject(obj);
    const reach = Math.hypot(Math.max(-box.min.x, box.max.x), Math.max(-box.min.z, box.max.z));
    const midY = (box.min.y + box.max.y) / 2, halfY = ((box.max.y - box.min.y) / 2) * margin;
    const t = Math.tan((camera.fov * Math.PI) / 360);
    const d = Math.max(halfY / t, (reach * margin) / (t * camera.aspect)) + reach * 0.35;
    camera.position.set(0, midY + halfY * 0.12, d);
    camera.lookAt(0, midY, 0);
    scene.getObjectByName('shade')?.scale.setScalar(Math.max(0.3, reach * 0.7));
  }
  return { renderer, scene, camera, resize, floor, frame };
}
