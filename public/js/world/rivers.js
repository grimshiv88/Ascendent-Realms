// Flowing rivers. The rivers lie at sea level and share the sea's flat surface (land.js), which has
// no way to know which way they run. Near you each river gets a ribbon of moving water laid along
// its course: its ripples and pale streaks of foam drift downstream, faster in the middle than at
// the banks, and it fades out at its edges into the still water under it, so no seam shows.
import * as THREE from 'three';
import { RIVER_LINES_M } from '../data/world-layout.mjs';

const REACH = 900;      // metres around you that the rivers flow
const REBUILD = 250;    // metres you walk before the ribbons are laid again
const HALF = 95;        // half the ribbon's width; it fades out over its outer quarter
const STEP = 18;        // metres between its rows
const LIFT = 0.07;      // over the still water (no flicker between the two: see depthlayer.js)
const FLOW = 0.9;       // metres a second the water runs

// pale foam streaks, long along the flow (a tileable picture, made once)
function streakTexture() {
  const W = 128, H = 512, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  let a = 7;
  const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  for (let i = 0; i < 90; i++) {
    const x = r() * W, y = r() * H, len = 30 + r() * 120, w = 0.6 + r() * 1.8;
    g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.45})`;
    for (const dx of [0, W, -W]) for (const dy of [0, H, -H]) { g.beginPath(); g.ellipse(x + dx, y + dy, w, len / 2, 0, 0, Math.PI * 2); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export function createRivers(scene, waterMat) {
  const streaks = streakTexture();
  const normal = waterMat.normalMap.clone();
  normal.repeat.set(1, 1);
  normal.needsUpdate = true;
  const time = { value: 0 }, glow = { value: 1 };
  const mat = new THREE.MeshStandardMaterial({
    color: waterMat.color, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 1, depthWrite: false,
    vertexColors: true, normalMap: normal, normalScale: new THREE.Vector2(0.5, 0.5),
  });
  // the ripples and streaks run along the ribbon (its v, in metres / 14), faster in the middle
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.uniforms.uStreaks = { value: streaks }; sh.uniforms.uGlow = glow;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aFlow;\nvarying vec2 vFlow;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFlow = aFlow;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uGlow;\nuniform sampler2D uStreaks;\nvarying vec2 vFlow;')
      // (vFlow.x: across the river, -1 to 1; vFlow.y: metres along it)
      .replace('#include <normal_fragment_maps>', `{
        float mid = 1.0 - vFlow.x * vFlow.x * 0.6;
        vec2 uvA = vec2(vFlow.x * 3.0, (vFlow.y - uTime * ${FLOW.toFixed(2)} * mid) / 14.0);
        vec2 uvB = vec2(vFlow.x * 2.1 + 0.37, (vFlow.y - uTime * ${(FLOW * 0.62).toFixed(2)} * mid) / 9.0);
        vec3 nA = texture2D(normalMap, uvA).xyz * 2.0 - 1.0, nB = texture2D(normalMap, uvB).xyz * 2.0 - 1.0;
        vec3 mapN = normalize(vec3((nA.xy + nB.xy) * normalScale, nA.z * nB.z));
        normal = normalize(tbn * mapN);
      }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        float mid = 1.0 - vFlow.x * vFlow.x * 0.6;
        float s = texture2D(uStreaks, vec2(vFlow.x * 1.3, (vFlow.y - uTime * ${FLOW.toFixed(2)} * mid) / 60.0)).r;
        totalEmissiveRadiance += vec3(0.85, 0.9, 0.95) * s * 0.22 * (0.15 + 0.85 * uGlow) * (1.0 - abs(vFlow.x) * 0.5);
      }`);
  };
  // (the tangent frame comes from the ribbon's uv, which runs across and along it like aFlow)
  mat.defines = { USE_TANGENT: '' };
  mat.customProgramCacheKey = () => 'river';

  let mesh = null, at = null;
  function lay(x, z) {
    at = { x, z };
    const pos = [], col = [], uv = [], flow = [], tan = [], idx = [];
    for (const line of RIVER_LINES_M) {
      // the stretches of this river within reach, cut into rows STEP apart
      const pts = line.pts;
      let run = null, along = 0;
      const flush = () => { if (run && run.length > 1) strip(run); run = null; };
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
        const n = Math.max(1, Math.ceil(len / STEP));
        for (let k = 0; k < n; k++) {
          const t = k / n, px = a.x + (b.x - a.x) * t, pz = a.z + (b.z - a.z) * t;
          const near = Math.hypot(px - x, pz - z) < REACH;
          if (near) (run ||= []).push({ x: px, z: pz, d: along + len * t });
          else flush();
        }
        along += len;
      }
      flush();
    }
    function strip(run) {
      const base = pos.length / 3;
      run.forEach((p, i) => {
        const q = run[Math.min(run.length - 1, i + 1)], o = run[Math.max(0, i - 1)];
        let dx = q.x - o.x, dz = q.z - o.z;
        const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const end = Math.min(1, i / 4, (run.length - 1 - i) / 4); // (it fades in and out at the ends of its reach)
        for (const s of [-1, -0.75, 0, 0.75, 1]) {
          pos.push(p.x - dz * HALF * s, LIFT, p.z + dx * HALF * s);
          const edge = 1 - THREE.MathUtils.smoothstep(Math.abs(s), 0.75, 1);
          col.push(1, 1, 1, edge * end);
          uv.push(s, p.d / 14);
          flow.push(s, p.d);
          tan.push(dx, 0, dz, 1);
        }
        if (i) for (let k = 0; k < 4; k++) { const A = base + (i - 1) * 5 + k, B = A + 5; idx.push(A, B, A + 1, A + 1, B, B + 1); }
      });
    }
    if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); mesh = null; }
    if (!idx.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 2));
    g.setAttribute('tangent', new THREE.Float32BufferAttribute(tan, 4));
    g.setIndex(idx);
    g.computeBoundingSphere();
    mesh = new THREE.Mesh(g, mat);
    mesh.renderOrder = 1; // (after the sea, which it lies over)
    mesh.receiveShadow = true;
    scene.add(mesh);
  }

  return {
    // where you are (whenever the land is updated)
    update(x, z) { if (!at || Math.hypot(x - at.x, z - at.z) > REBUILD) lay(x, z); },
    // the clock, and how much light there is (the foam streaks are lit by it)
    animate(t, light = 1) { time.value = t; glow.value = light; },
    setVisible(v) { if (mesh) mesh.visible = v; },
    dispose() { if (mesh) { scene.remove(mesh); mesh.geometry.dispose(); } mat.dispose(); streaks.dispose(); },
  };
}
