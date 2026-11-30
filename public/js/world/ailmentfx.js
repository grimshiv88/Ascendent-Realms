import * as THREE from 'three';
import { applyAilment, stepAilments, ailmentIcons } from '../data/ailments.mjs';

// What ails a monster, shown on it: flames on a burning one, frost drifting round a chilled one, a
// shell of ice on a frozen one, sparks on a shocked one, drips on a soaked one, bubbles of poison,
// stars round the head of one knocked down, and the icons over its name tag (nametags.js).
// Kept cheap: every particle of every ailment is one Points cloud (one draw call), every frozen
// monster one instance of one ice mesh, and the icons a small pool of sprites redrawn only when
// they change. Only the monsters that have something are visited each frame, and particles are
// drawn only within FX_FAR metres.
const MAX_PTS = 600, MAX_ICE = 24, ICON_POOL = 16, FX_FAR = 70;
// colour, particles for a man-sized foe, how they move
const LOOK = {
  burn: [0xff6a10, 14, 'rise'], frost: [0xcff0ff, 9, 'drift'], shock: [0xfff27a, 10, 'jitter'],
  soak: [0x4aa8ff, 8, 'drip'], poison: [0x7dde3c, 8, 'bubble'], bleed: [0xc0101a, 5, 'drip'],
  wither: [0x9a4ce0, 9, 'bubble'], quake: [0xffe066, 5, 'halo'], gust: [0xe0f4ff, 6, 'halo'],
  dazzle: [0xfff6c0, 6, 'halo'], frozen: [0xe8f8ff, 4, 'drift'],
};

function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const g = c.getContext('2d'), r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.7)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

// `onHurt(m, id, dmg)`: a lasting hurt lands (burn, poison...); `onWords(m, text)`: 'Frozen!' and such
export function createAilments(scene, camera, { onHurt, onWords }) {
  const hit = new Set(); // the monsters that have an ailment (or are resting from one)
  // ---- the particles ----
  const pos = new Float32Array(MAX_PTS * 3), col = new Float32Array(MAX_PTS * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setDrawRange(0, 0);
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.5, map: dotTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false; pts.renderOrder = 5; pts.visible = false;
  scene.add(pts);
  const tint = {};
  for (const id in LOOK) tint[id] = new THREE.Color(LOOK[id][0]);
  // ---- ice over a frozen one ----
  const iceGeo = new THREE.IcosahedronGeometry(1, 1);
  const ice = new THREE.InstancedMesh(iceGeo, new THREE.MeshStandardMaterial({ color: 0xc8ecff, emissive: 0x16324a, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.5, flatShading: true, depthWrite: false }), MAX_ICE);
  ice.count = 0; ice.frustumCulled = false; ice.visible = false;
  scene.add(ice);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), at = new THREE.Vector3();
  // ---- the icons over the name tag ----
  const pool = [];
  for (let i = 0; i < ICON_POOL; i++) {
    const c = document.createElement('canvas'); c.width = 160; c.height = 40;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false }));
    sprite.renderOrder = 51; sprite.visible = false; // (shown only while nametags.js places it)
    scene.add(sprite);
    pool.push({ sprite, c, tex, text: '', m: null });
  }
  function iconFor(m, text) {
    let slot = m.ailSlot;
    if (!text) { if (slot) { slot.m = null; m.ailSlot = null; } m.ailIcon = null; return; }
    if (!slot) { slot = pool.find((p) => !p.m); if (!slot) return; slot.m = m; slot.text = ''; m.ailSlot = slot; }
    if (slot.text !== text) {
      slot.text = text;
      const g = slot.c.getContext('2d');
      g.clearRect(0, 0, 160, 40);
      g.font = '30px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(text, 80, 21);
      slot.tex.needsUpdate = true;
    }
    m.ailIcon = slot.sprite;
  }

  const hurts = [];
  function update(dt, t, alive) {
    let n = 0, nIce = 0;
    const cx = camera.position.x, cz = camera.position.z;
    for (const m of hit) {
      if (m.dead || m.hp <= 0 || !alive(m)) { forget(m); continue; }
      hurts.length = 0;
      const left = stepAilments(m, dt, hurts);
      for (let i = 0; i < hurts.length; i += 2) { onHurt(m, hurts[i], hurts[i + 1]); if (m.dead || m.hp <= 0) break; }
      if (!left || m.dead || m.hp <= 0) { forget(m); continue; }
      iconFor(m, m.tag?.sprite.visible ? ailmentIcons(m) : '');
      if (!m.ail || !m.body?.visible || Math.abs(m.x - cx) > FX_FAR || Math.abs(m.z - cz) > FX_FAR) continue;
      const r = Math.max(0.3, Math.min(m.radius || 0.5, 3)), h = Math.max(0.5, m.height || 1.6), base = m.body.position.y;
      const big = Math.min(3, Math.max(1, h / 1.8));
      for (const id in m.ail) {
        const look = LOOK[id];
        if (!look || (id === 'frost' && m.ail.frozen)) continue;
        if (id === 'frozen' && nIce < MAX_ICE) {
          at.set(m.x, base + h * 0.5, m.z); sc.set(r * 1.2 + 0.2, h * 0.6 + 0.12, r * 1.2 + 0.2);
          ice.setMatrixAt(nIce++, mtx.compose(at, q, sc));
        }
        const k = Math.round(look[1] * big), how = look[2], tc = tint[id];
        for (let i = 0; i < k && n < MAX_PTS; i++, n++) {
          const f = i / k, a = i * 2.39996 + (m.seed || 0);
          let x = m.x, y = base, z = m.z;
          if (how === 'rise') { const p = (t * 1.3 + f) % 1; const rr = r * (1.1 - p * 0.5); x += Math.sin(a) * rr; z += Math.cos(a) * rr; y += h * (0.1 + p); }
          else if (how === 'drift') { const p = (t * 0.25 + f * 1.7) % 1, aa = a + t * 0.7; x += Math.sin(aa) * r * 1.1; z += Math.cos(aa) * r * 1.1; y += h * (1.05 - p); }
          else if (how === 'jitter') { x += (Math.random() - 0.5) * r * 2.2; z += (Math.random() - 0.5) * r * 2.2; y += Math.random() * h; }
          else if (how === 'drip') { const p = (t * 1.4 + f) % 1; x += Math.sin(a) * r * 0.8; z += Math.cos(a) * r * 0.8; y += h * (0.9 - p * 0.9); }
          else if (how === 'bubble') { const p = (t * 0.6 + f) % 1, aa = a + p * 2; x += Math.sin(aa) * r * 0.9; z += Math.cos(aa) * r * 0.9; y += h * (0.2 + p * 0.9); }
          else { const aa = t * 4 + f * 6.2832, rr = Math.max(0.35, r * 0.6); x += Math.sin(aa) * rr; z += Math.cos(aa) * rr; y += h + 0.25; }
          pos[n * 3] = x; pos[n * 3 + 1] = y; pos[n * 3 + 2] = z;
          col[n * 3] = tc.r; col[n * 3 + 1] = tc.g; col[n * 3 + 2] = tc.b;
        }
      }
    }
    geo.setDrawRange(0, n);
    pts.visible = n > 0;
    if (n) { geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; }
    ice.count = nIce; ice.visible = nIce > 0;
    if (nIce) ice.instanceMatrix.needsUpdate = true;
  }
  function forget(m) {
    hit.delete(m);
    iconFor(m, '');
    if (m.dead || m.hp <= 0) { delete m.ail; m.stun = 0; m.slowBy = undefined; m.miss = 0; }
  }

  return {
    update,
    // put an ailment on it (see data/ailments.mjs for the options)
    apply(m, id, opts) {
      const words = applyAilment(m, id, opts);
      if (m.ail || m.ailRest) hit.add(m);
      if (words) onWords(m, words);
    },
  };
}
