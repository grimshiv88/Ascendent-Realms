// A pillar of light up to the sky over each place you marked on the world map (mapview.js), in the
// mark's colour, so you can see from far away where to go. It grows wider with distance so it never
// thins to nothing, and over it floats the mark's name and how far you are from it, the same size on
// screen near or far. Only you see your own marks.
import * as THREE from 'three';
import { surfaceAt } from '../data/world-layout.mjs';

const HEIGHT = 900;      // metres: up into the clouds
const SEEN_TO = 30000;   // beams further away than this are not drawn

// how far away a mark is, as the label shows it: to 10 m close by, to a tenth of a km further out
const markDistance = (d) => (d < 1000 ? `${Math.round(d / 10) * 10} m` : d < 100000 ? `${(d / 1000).toFixed(1)} km` : `${Math.round(d / 1000)} km`);

// the mark's name, and under it the distance (redrawn only when that changes)
function labelSprite(name, colour) {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 160;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, fog: false }));
  s.renderOrder = 10; // drawn over hills and trees, so it can always be found
  let shownAs = '';
  s.userData.distance = (text) => {
    if (text === shownAs) return;
    shownAs = text;
    g.clearRect(0, 0, 512, 160);
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 9; g.strokeStyle = 'rgba(0, 0, 0, 0.85)';
    g.font = '700 46px Cinzel, Georgia, serif';
    g.strokeText(name, 256, 48); g.fillStyle = colour; g.fillText(name, 256, 48);
    g.font = '700 50px Cinzel, Georgia, serif';
    g.strokeText(text, 256, 116); g.fillStyle = '#ffffff'; g.fillText(text, 256, 116);
    tex.needsUpdate = true;
  };
  return s;
}

// `hidden()`: true while you are indoors or underground, where the sky can't be seen
// `me()`: where you are ({ x, z }), to measure how far each mark is
export function createMarkBeams(scene, hidden = () => false, me = () => null) {
  const root = new THREE.Group();
  root.name = 'mark-beams';
  scene.add(root);
  const shown = new Map(); // mark id -> { key, group, dispose }
  const geo = new THREE.CylinderGeometry(1, 1, 1, 20, 1, true);
  geo.translate(0, 0.5, 0); // grows up from the ground

  function build(m) {
    const colour = new THREE.Color(m.colour || '#ffd23f');
    const group = new THREE.Group();
    const at = surfaceAt(m.x, m.z);
    group.position.set(m.x, (Number.isFinite(at) ? at : 0) - 2, m.z);
    const glow = new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
    // (the core is laid on, not added to the light behind it: added light vanishes against pale fog,
    // mist or snow, and the mark could not be found in bad weather)
    const core = new THREE.MeshBasicMaterial({ color: colour.clone().lerp(new THREE.Color('#ffffff'), 0.2), transparent: true, opacity: 0.55, depthWrite: false, fog: false, side: THREE.DoubleSide });
    const outer = new THREE.Mesh(geo, glow), inner = new THREE.Mesh(geo, core);
    outer.frustumCulled = inner.frustumCulled = false;
    outer.renderOrder = inner.renderOrder = 8; // (after the weather's rain, snow and fog sheets)
    const sprite = labelSprite(m.name || 'Marked place', `#${colour.getHexString()}`);
    group.add(outer, inner, sprite);
    // every frame: wider the further you are (so it stays a few pixels wide), softly pulsing
    outer.onBeforeRender = (r, s, cam) => {
      const d = Math.hypot(cam.position.x - m.x, cam.position.z - m.z);
      const far = d > SEEN_TO || hidden();
      const t = performance.now() / 1000;
      const w = Math.max(0.9, d * 0.0035);
      outer.scale.set(w, HEIGHT, w);
      inner.scale.set(w * 0.35, HEIGHT, w * 0.35);
      // (faded out rather than hidden, so this keeps running and brings it back)
      glow.opacity = far ? 0 : 0.3 + Math.sin(t * 2) * 0.06;
      core.opacity = far ? 0 : 0.6 + Math.sin(t * 2 + 1) * 0.1;
      // the label: a steady size on screen, a little way up the beam
      sprite.visible = !far;
      if (far) return;
      const p = me();
      sprite.userData.distance(markDistance(p ? Math.hypot(p.x - m.x, p.z - m.z) : d));
      const k = Math.max(5, d * 0.4);
      sprite.scale.set(k, k * 0.3125, 1);
      sprite.position.y = Math.min(HEIGHT * 0.8, 9 + d * 0.06) + Math.sin(t * 1.6) * 0.4;
    };
    return {
      group,
      dispose() { glow.dispose(); core.dispose(); sprite.material.map.dispose(); sprite.material.dispose(); },
    };
  }

  return {
    // the marks as they stand now: new ones get a beam, removed ones lose theirs
    set(list = []) {
      const want = new Map(list.map((m) => [m.id, m]));
      for (const [id, b] of shown) {
        const m = want.get(id);
        if (!m || b.key !== `${m.x},${m.z},${m.name},${m.colour}`) { root.remove(b.group); b.dispose(); shown.delete(id); }
      }
      for (const m of list) {
        if (shown.has(m.id) || !Number.isFinite(m.x) || !Number.isFinite(m.z)) continue;
        const b = build(m);
        b.key = `${m.x},${m.z},${m.name},${m.colour}`;
        root.add(b.group);
        shown.set(m.id, b);
      }
    },
  };
}
