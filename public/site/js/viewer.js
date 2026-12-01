// The Codex's turning model of an item: the same model the game draws (characters/icons.js), lit in
// the same studio, that you turn all the way round by dragging (or with the arrow keys). It turns
// slowly by itself while you leave it be, unless the device asks for less motion.
// One WebGL canvas serves the whole site: opening another item moves it to the new page, so the
// site never holds more than one drawing context however many items are looked at.
import * as THREE from 'three';
import { itemModel, lightStudio } from '../../js/characters/icons.js';

let renderer = null, scene = null, camera = null, holder = null, current = null;
const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const view = { yaw: 0.6, pitch: 0.12, dist: 3, idleAt: 0, turning: false, running: false, shown: false, box: null };

function setup() {
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.4; // (a touch brighter than the bag's pictures: it sits on a dark page)
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1, 0.01, 60);
  lightStudio(renderer, scene);
  holder = new THREE.Group();
  scene.add(holder);
  const cv = renderer.domElement;
  cv.className = 'viewer-canvas';
  cv.tabIndex = 0;
  cv.setAttribute('role', 'img');
  // drag to turn it (up and down a little too); a tap does nothing else
  let drag = null;
  cv.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, pitch: view.pitch }; cv.setPointerCapture(e.pointerId); view.turning = true; wake(); });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return;
    view.yaw = drag.yaw + (e.clientX - drag.x) * 0.011;
    view.pitch = Math.max(-0.7, Math.min(0.9, drag.pitch + (e.clientY - drag.y) * 0.006));
    wake();
  });
  const up = () => { drag = null; view.turning = false; view.idleAt = performance.now(); };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key];
    if (!k) return;
    e.preventDefault();
    view.yaw += k[0]; view.pitch = Math.max(-0.7, Math.min(0.9, view.pitch + k[1])); view.idleAt = performance.now();
    wake();
  });
  // drawn only while it is on the screen
  new IntersectionObserver((list) => { view.shown = list.some((q) => q.isIntersecting); if (view.shown) wake(); }).observe(cv);
}

function place(id, plus) {
  for (const o of holder.children) { holder.remove(o); o.traverse((q) => q.geometry?.dispose()); }
  const obj = itemModel(id, plus);
  if (!obj) return false;
  obj.rotation.set(0, 0, 0); // (upright on the turntable, not leaning as in the bag's pictures)
  delete obj.userData.focus;
  holder.add(obj);
  holder.position.set(0, 0, 0);
  holder.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(holder);
  const centre = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
  holder.position.sub(centre);
  // far enough back that it stays in the picture whichever way it is turned
  const across = Math.hypot(size.x, size.z), tall = size.y;
  const fit = (s) => s / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  view.dist = Math.max(fit(tall) * 1.12, fit(across) * 1.25, 0.4) + across / 2;
  view.yaw = 0.6; view.pitch = 0.12; view.idleAt = performance.now();
  return true;
}

function frame(t) {
  const cv = renderer.domElement;
  if (!cv.isConnected || !view.shown || document.hidden) { view.running = false; return; }
  const w = cv.clientWidth, h = cv.clientHeight;
  if (w && h && (cv.width !== Math.round(w * renderer.getPixelRatio()) || cv.height !== Math.round(h * renderer.getPixelRatio()))) {
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  // turning by itself once left alone for a moment
  const idle = !view.turning && t - view.idleAt > 2500;
  if (idle && !still) view.yaw += 0.006;
  camera.position.set(Math.sin(view.yaw) * Math.cos(view.pitch) * view.dist, Math.sin(view.pitch) * view.dist, Math.cos(view.yaw) * Math.cos(view.pitch) * view.dist);
  camera.lookAt(0, 0, 0);
  renderer.render(scene, camera);
  // (with nothing moving, it stops drawing until you touch it)
  if (view.turning || !idle || !still) requestAnimationFrame(frame);
  else view.running = false;
}
function wake() { if (!view.running && renderer) { view.running = true; requestAnimationFrame(frame); } }
document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

// The turning model of an item, as an element to put in a page (null when it has no model or the
// device has no WebGL). `name` is read out to screen readers.
export function itemViewer(id, name, plus = 0) {
  try {
    if (!renderer) setup();
    if (!place(id, plus)) return null;
  } catch {
    return null;
  }
  current = id;
  const box = document.createElement('figure');
  box.className = 'viewer';
  renderer.domElement.setAttribute('aria-label', `${name}, a 3D model. Drag, or use the arrow keys, to turn it.`);
  box.append(renderer.domElement);
  const hint = document.createElement('figcaption');
  hint.className = 'viewer-hint';
  hint.textContent = 'Drag to turn it all the way round';
  box.append(hint);
  view.shown = true;
  wake();
  return box;
}
export const viewing = () => current;
