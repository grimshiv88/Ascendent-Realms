// Waterfalls. Wherever the land drops away steeply (a canyon's rim, a cliff in the hills) a stream
// may run to the edge and pour over it: a sheet of falling water with streaks racing down it,
// white where it breaks, a pool at the foot churned to foam, and spray drifting up out of it.
// Where they are is worked out from the land itself, the same for every player: the world is cut
// into squares 2 km across and each square gets at most one, at its steepest good drop.
// Cost: they are only looked for in the squares round you (one square a frame, a few thousand
// height samples), and each one is a handful of drawn things.
import * as THREE from 'three';
import { sample, cityFloorAt, safeZoneAt } from '../data/world-layout.mjs';

const CELL = 2000;        // metres: one waterfall at most in a square this wide
const TRIES = 24;         // spots tried in each square
const MIN_DROP = 18;      // metres it must fall
const SHOWN = 2600;       // metres away it is still drawn
const DRY = new Set(['desert', 'oasis', 'savannah', 'badlands', 'volcanic', 'icefield', 'swamp']);
const G = 9.81;

const o = {};
// the best waterfall in square (cx, cz), or null
export function waterfallIn(cx, cz) {
  let seed = (Math.imul(cx, 73856093) ^ Math.imul(cz, 19349663)) >>> 0;
  const r = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  let best = null;
  for (let k = 0; k < TRIES; k++) {
    const x = (cx + 0.1 + r() * 0.8) * CELL, z = (cz + 0.1 + r() * 0.8) * CELL;
    const q = sample(x, z, o);
    if (!q.region || q.h < 8 || q.h - q.water < 8 || q.ice || q.h > 600 || DRY.has(q.biome) || (q.sav || 0) > 0.4) continue;
    const h0 = q.h;
    for (let d = 0; d < 8; d++) {
      const a = (d / 8) * Math.PI * 2, ax = Math.cos(a), az = Math.sin(a);
      const drop = h0 - sample(x + ax * 24, z + az * 24, o).h;
      if (drop < MIN_DROP || (best && drop <= best.drop)) continue;
      // the ground behind the edge is fairly flat (a stream can run along it)
      if (Math.abs(sample(x - ax * 20, z - az * 20, o).h - h0) > 4) continue;
      best = { x, z, ax, az, drop, h0 };
    }
  }
  if (!best || cityFloorAt(best.x, best.z, 40) || safeZoneAt(best.x, best.z)) return null;
  return shape(best, r);
}

// its course: a stream over the top to the lip, then the fall, then the pool
function shape(b, r) {
  const { ax, az } = b;
  // the lip: the first point along the way where the ground drops away
  let lip = 0;
  for (let d = 0; d < 30; d += 0.5) if (sample(b.x + ax * d, b.z + az * d, o).h < b.h0 - 1.2) { lip = d; break; }
  const lx = b.x + ax * lip, lz = b.z + az * lip, top = sample(lx - ax * 0.5, lz - az * 0.5, o).h;
  // the cliff below the lip: how far out the rock stands at each depth, and where the foot is
  const wall = []; // [out, height] (the highest rock across the fall's width, at each distance out)
  let foot = null;
  const width = 5 + r() * 6, sx = -az, sz = ax;
  for (let d = 0.5; d < 60; d += 0.5) {
    let h = -1e9;
    for (const k of [-0.6, -0.3, 0, 0.3, 0.6]) h = Math.max(h, sample(lx + ax * d + sx * width * k, lz + az * d + sz * width * k, o).h);
    wall.push([d, h]);
    const next = sample(lx + ax * (d + 1.5), lz + az * (d + 1.5), o).h;
    if (top - h > MIN_DROP * 0.7 && h - next < 0.4) { foot = { d, h }; break; }
  }
  if (!foot) return null;
  return { x: lx, z: lz, ax, az, sx, sz, top, wall, foot, width, drop: top - foot.h, seed: r() };
}

// streaks: long pale strands of water, with gaps (a tileable picture, made once)
function strandTexture() {
  const W = 256, H = 256, c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = 'rgb(150,150,150)'; g.fillRect(0, 0, W, H);
  let a = 5;
  const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  for (let i = 0; i < 260; i++) {
    const x = r() * W, y = r() * H, len = 20 + r() * 90, w = 0.8 + r() * 2.6, v = r();
    g.fillStyle = v < 0.55 ? `rgba(255,255,255,${0.35 + r() * 0.5})` : `rgba(40,60,70,${0.2 + r() * 0.3})`;
    for (const dx of [0, W, -W]) for (const dy of [0, H, -H]) { g.beginPath(); g.ellipse(x + dx, y + dy, w, len / 2, 0, 0, Math.PI * 2); g.fill(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// churned water: soft overlapping blobs of foam (a tileable picture, made once)
function churnTexture() {
  const W = 128, c = document.createElement('canvas');
  c.width = c.height = W;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
  let a = 9;
  const r = () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
  for (let i = 0; i < 70; i++) {
    const x = r() * W, y = r() * W, rad = 3 + r() * 11;
    for (const dx of [0, W, -W]) for (const dy of [0, W, -W]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, rad);
      gr.addColorStop(0, `rgba(255,255,255,${0.3 + r() * 0.4})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x + dx - rad, y + dy - rad, rad * 2, rad * 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// a soft round puff, for the spray
function puffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)'); grad.addColorStop(0.5, 'rgba(255,255,255,0.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

export function createWaterfalls(scene) {
  const strands = strandTexture(), puff = puffTexture(), churnTex = churnTexture();
  const time = { value: 0 }, glow = { value: 1 };
  // the falling and running water: lit like water, its strands drawn on it moving with the flow
  // (aFlow.x: across, -1 to 1; aFlow.y: seconds the water has taken to get here, so it speeds up
  // as it falls; aFlow.z: 0 on the stream, 1 falling)
  const sheetMat = new THREE.MeshStandardMaterial({ color: '#b9d6dd', roughness: 0.25, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexColors: true });
  sheetMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.uniforms.uStrands = { value: strands }; sh.uniforms.uGlow = glow;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFlow;\nvarying vec3 vFlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uGlow;\nuniform sampler2D uStrands;\nvarying vec3 vFlow;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float s1 = texture2D(uStrands, vec2(vFlow.x * 1.3, vFlow.y * 0.9 - uTime * 0.9)).r;
        float s2 = texture2D(uStrands, vec2(vFlow.x * 2.1 + 0.4, vFlow.y * 1.6 - uTime * 1.45)).r;
        float s = (s1 * 0.6 + s2 * 0.4);
        float edge = abs(vFlow.x);
        // falling water breaks up white, most at its edges and as it nears the foot
        float white = clamp((s - 0.6) * 3.2 + vFlow.z * (0.12 + edge * 0.4), 0.0, 1.0);
        diffuseColor.rgb = mix(vec3(0.22, 0.42, 0.46), vec3(0.95, 0.97, 0.98), white);
        diffuseColor.a *= mix(0.5, 0.95, white) * (1.0 - smoothstep(0.7, 1.0, edge) * (0.5 + 0.5 * s));
        totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * white * 0.16 * (0.15 + 0.85 * uGlow);
      }`);
  };
  sheetMat.customProgramCacheKey = () => 'waterfall';
  // the pool at the foot: still water with a ring of churned foam
  const poolMat = new THREE.MeshStandardMaterial({ color: '#1d4651', roughness: 0.2, metalness: 0.1, transparent: true, opacity: 0.9, depthWrite: false });
  poolMat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.uniforms.uStrands = { value: churnTex };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPool;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPool = position.xy;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform sampler2D uStrands;\nvarying vec2 vPool;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      {
        float r = length(vPool);
        // (the foam boils out from where the water lands, and thins towards the pool's rim)
        vec2 outw = vPool / max(r, 0.05);
        float churn = texture2D(uStrands, vPool * 0.6 - outw * uTime * 0.12).r * 0.6 + texture2D(uStrands, vPool.yx * 1.3 + vec2(uTime * 0.05, 0.0)).r * 0.4;
        float foam = smoothstep(0.45, 0.0, r) * (0.5 + 0.5 * churn) + smoothstep(0.25, 0.6, churn) * (1.0 - smoothstep(0.2, 0.85, r)) * 0.75;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.95, 0.96), clamp(foam, 0.0, 1.0));
        diffuseColor.a *= 1.0 - smoothstep(0.8, 1.0, r);
      }`);
  };
  poolMat.customProgramCacheKey = () => 'waterfall-pool';
  const sprayMat = new THREE.SpriteMaterial({ map: puff, color: '#eef4f6', transparent: true, depthWrite: false, opacity: 0.5 });

  const cells = new Map(); // "cx,cz" -> { fall, group } (fall null where there is none)
  let queue = [];

  function build(f) {
    const group = new THREE.Group();
    // the course: points along the stream (on the ground), over the lip, down the face
    const path = []; // { x, y, z, t (seconds), fall (0/1) }
    let secs = 0;
    for (let d = -26; d <= 0; d += 2) {
      const x = f.x + f.ax * d, z = f.z + f.az * d;
      path.push({ x, y: Math.max(sample(x, z, o).h, f.top) + 0.25, z, t: secs, fall: 0 });
      secs += 2 / 1.6; // (a stream runs at about 1.6 m/s)
    }
    const v0 = 2.2; // m/s over the lip
    const rows = Math.max(10, Math.ceil(f.drop / 1.5));
    for (let i = 1; i <= rows; i++) {
      const fallen = (f.drop * i) / rows, tt = Math.sqrt((2 * fallen) / G);
      // out from the lip: thrown clear, but never into the rock
      let out = v0 * tt;
      for (const [d, h] of f.wall) if (h > f.top - fallen - 1.5 && d + 1.6 > out) out = d + 1.6;
      path.push({ x: f.x + f.ax * out, y: f.top - fallen + 0.1, z: f.z + f.az * out, t: secs + tt * 2.2, fall: 1 });
    }
    // the ribbon, three strips across
    const pos = [], col = [], flow = [], idx = [];
    const across = [-1, -0.45, 0, 0.45, 1];
    path.forEach((p, i) => {
      const spread = p.fall ? 1 + (p.t - path[13].t) * 0.12 : 0.7 + 0.3 * (i / 13); // (it fans out a little as it falls)
      for (const s of across) {
        const w = (f.width / 2) * s * spread;
        pos.push(p.x + f.sx * w, p.y, p.z + f.sz * w);
        const end = Math.min(1, i / 3);
        col.push(1, 1, 1, end);
        flow.push(s, p.t, p.fall);
      }
      if (i) for (let k = 0; k < across.length - 1; k++) { const A = (i - 1) * across.length + k, B = A + across.length; idx.push(A, B, A + 1, A + 1, B, B + 1); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
    g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    g.computeBoundingSphere();
    const sheet = new THREE.Mesh(g, sheetMat);
    sheet.renderOrder = 2;
    group.add(sheet);
    // the pool, and the spray over it
    const last = path[path.length - 1], R = f.width * 1.3;
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 40), poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.scale.setScalar(R);
    pool.position.set(last.x + f.ax * R * 0.35, f.foot.h + 0.35, last.z + f.az * R * 0.35);
    pool.renderOrder = 1;
    group.add(pool);
    const spray = [];
    for (let k = 0; k < 18; k++) {
      const sp = new THREE.Sprite(sprayMat);
      sp.userData = { k, ox: (Math.random() - 0.5) * f.width, oz: Math.random() * f.width * 0.6 };
      group.add(sp);
      spray.push(sp);
    }
    group.userData = { spray, at: { x: last.x, y: f.foot.h, z: last.z }, f };
    scene.add(group);
    return group;
  }

  function animate(t, light = 1) {
    time.value = t; glow.value = light;
    for (const c of cells.values()) {
      if (!c.group?.visible) continue;
      const { spray, at, f } = c.group.userData;
      for (const sp of spray) {
        const u = sp.userData, life = ((t * 0.35 + u.k * 0.137) % 1);
        sp.position.set(at.x + f.sx * u.ox + f.ax * u.oz, at.y + 0.5 + life * Math.min(14, f.drop * 0.4), at.z + f.sz * u.ox + f.az * u.oz);
        sp.scale.setScalar(2 + life * (3 + f.width * 0.5));
      }
      sprayMat.opacity = 0.3;
    }
  }

  let lastCell = null;
  function update(x, z) {
    const pcx = Math.floor(x / CELL), pcz = Math.floor(z / CELL), here = `${pcx},${pcz}`;
    if (here !== lastCell) {
      lastCell = here;
      const want = new Set();
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) want.add(`${pcx + i},${pcz + j}`);
      for (const [k, c] of cells) if (!want.has(k)) { if (c.group) { scene.remove(c.group); c.group.children[0].geometry.dispose(); c.group.children[1].geometry.dispose(); } cells.delete(k); }
      queue = [...want].filter((k) => !cells.has(k));
    }
    // (one square a call: a few hundred height samples)
    if (queue.length) {
      const k = queue.shift(), [cx, cz] = k.split(',').map(Number);
      const f = waterfallIn(cx, cz);
      cells.set(k, { fall: f, group: f ? build(f) : null });
    }
    for (const c of cells.values()) if (c.group) c.group.visible = Math.hypot(x - c.fall.x, z - c.fall.z) < SHOWN;
  }

  return {
    update, animate,
    get list() { return [...cells.values()].filter((c) => c.fall).map((c) => c.fall); },
    setVisible(v) { for (const c of cells.values()) if (c.group) c.group.visible = v; },
    dispose() { for (const c of cells.values()) if (c.group) scene.remove(c.group); cells.clear(); sheetMat.dispose(); poolMat.dispose(); sprayMat.dispose(); strands.dispose(); puff.dispose(); churnTex.dispose(); },
  };
}
