// The Builder View (V): your land in 3D from above, with ready-made buildings and single pieces to
// place on it. Pieces you place go into a plan first; Build pays for the whole plan at once.
import * as THREE from 'three';
import { codesFor, actionFor, closeKey } from './data/controls.mjs';
import { heightAt, sample, PLOT } from './data/world-layout.mjs';
import { colourOf } from './world/terrainmap.js';
import {
  CELL, STOREY, MAX_LEVEL, PIECES, BUILDINGS, isRuler, homePlot, pieceKey, placeBuilding, buildingSize,
  piecesCost, removeCost, buildingCost, hireMinutes, applyBuild, READY_MARKUP, PIECE_GROUPS, BUILDING_GROUPS, buildingNeeds, MASTER_FEE, unknownFor,
  RULER_TEXT, WALL_STYLES, WALL_SHAPES, MAX_PATH, fitWall, wallSize, wallCost, minutesFor, MATERIALS, sizeName, matOrDef, sizeOrDef,
} from './data/building.mjs';
import { DISCOVERIES, DISCOVERY_IDS, inSight } from './data/discoveries.mjs';
import { ITEMS } from './data/items.mjs';
import { buildPieces, storeyY } from './world/buildings.js';
import { buildingPic, wallPic, picImg } from './world/buildthumbs.js';
import { money } from './data/money.mjs';
import { SHAPES, MAX_SHAPE, outline, shapeSpots } from './data/shapes.mjs';
import { planDig, digLine, MAX_DEPTH, MAX_DIG_PATH, DIG_EDGES, DIG_PRICE } from './data/dig.mjs';

import { esc } from './esc.mjs';
const ghost = (color) => new THREE.MeshStandardMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false });
const LOOKS = { ok: ghost('#5fe07a'), bad: ghost('#ff5040'), plan: ghost('#6ab4ff'), remove: ghost('#ff9a30') };
const digPost = new THREE.BoxGeometry(1.2, 1, 1.2);

// What still locks something that needs these discoveries: named if you can see it coming, a mystery if not
export const lockText = (lacks, known) => `🔒 Needs ${lacks.map((id) => (inSight(id, known) ? DISCOVERIES[id].name : 'something not discovered yet')).join(' and ')}`;
// A ready building or wall you don't know how to make yet: a hired builder can still raise it, for more
const FEE_PCT = Math.round((MASTER_FEE - 1) * 100);
export const hireOnlyText = (lacks, known) => `${lockText(lacks, known)} to build it yourself. Hire a builder and they bring the know-how and materials (+${FEE_PCT}%).`;
// a little picture of each shape, drawn from the same outline the pieces follow
const shapeIcon = (kind) => {
  if (kind === 'one') return '<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="6" height="6"/></svg>';
  if (kind === 'free') return '<svg viewBox="0 0 20 20" aria-hidden="true"><polyline points="2,15 5,8 9,12 12,4 15,10 18,6"/></svg>';
  const pts = kind === 'line' ? outline(kind, { u: 3, v: 17 }, { u: 17, v: 3 }) : kind === 'square' ? outline(kind, { u: 3, v: 4 }, { u: 17, v: 16 }) : outline(kind, { u: 10, v: 10.5 }, { u: 10, v: 2.5 });
  return `<svg viewBox="0 0 20 20" aria-hidden="true"><polyline points="${pts.map((p) => `${p.u.toFixed(1)},${p.v.toFixed(1)}`).join(' ')}"/></svg>`;
};
// names for what the Builder shows
const shapeName = (id) => (id === 'free' ? 'Draw by hand' : SHAPES.find(([k]) => k === id)[2]);
const wallName = (w) => { const st = WALL_STYLES[w.style], m = st.mats.includes(w.m) ? w.m : st.mats[0]; return st.mats.length > 1 ? `${MATERIALS[m].name} ${st.name.toLowerCase()}` : st.name; };
const designText = (type, s, m) => [MATERIALS[matOrDef(type, m)].name, BUILDINGS[type].sizes.length > 1 ? sizeName(type, sizeOrDef(type, s)) : ''].filter(Boolean).join(', ');
const storeys = (type, s) => { const n = 1 + Math.max(...BUILDINGS[type].sizes[s].pieces().map((p) => p.l)); return `${n} storey${n === 1 ? '' : 's'}`; };
const WHY_NOT = { known: 'You already know this.', needs: 'You can\'t picture this yet. Discover the basics first.', built: 'You need more building behind you first. Put up more pieces on your land.', parts: 'You don\'t have the materials for the experiment yet.' };

// `opts`: { plots (everyone's, with mine/flat/pieces), cls, coins(), build(body) -> Promise<plots>, onClose, onWalk, onBridge,
//   known() -> discovery ids, count(item) -> how many in the bag, discover(id, built) -> 'ok' or why not }
export function openBuilder(host, opts) {
  let plots = opts.plots;
  const mineOf = () => plots.filter((p) => p.mine);
  if (!mineOf().length) return null;

  host.innerHTML = `
    <div class="builder" role="dialog" aria-label="Builder View">
      <canvas class="bv-canvas"></canvas>
      <div class="bv-top">
        <h2>Builder View</h2>
        <span class="bv-coins"></span>
        <button type="button" class="bv-walk" data-bv="walk" title="Walk about your land and build from your character">Build from your character</button>
        <button type="button" class="bv-walk" data-bv="bridge" title="Stand at the edge of a canyon and build a bridge across it">Build a bridge</button>
        <button type="button" class="bv-close" data-bv="close" aria-label="Close">×</button>
      </div>
      <p class="bv-msg" role="status"></p>
      <div class="bv-panel">
        <div class="bv-tabs" role="tablist">
          <button type="button" data-tab="ready" role="tab">Ready buildings</button>
          <button type="button" data-tab="pieces" role="tab">Pieces</button>
          <button type="button" data-tab="remove" role="tab">Remove</button>
          <button type="button" data-tab="dig" role="tab">Dig</button>
          <button type="button" data-tab="discover" role="tab">Discoveries</button>
        </div>
        <div class="bv-tools"></div>
        <div class="bv-strip">
          <button type="button" class="bv-scroll" data-scroll="-1" aria-label="Scroll left">‹</button>
          <div class="bv-cards"></div>
          <button type="button" class="bv-scroll" data-scroll="1" aria-label="Scroll right">›</button>
        </div>
      </div>
    </div>`;
  const root = host.querySelector('.builder');
  const canvas = root.querySelector('canvas');
  const $ = (s) => root.querySelector(s);
  // the list of buildings and pieces is wider than the screen: arrows and the mouse wheel move it sideways
  const cards = $('.bv-cards');
  for (const b of root.querySelectorAll('[data-scroll]')) b.addEventListener('click', () => cards.scrollBy({ left: Number(b.dataset.scroll) * cards.clientWidth * 0.8, behavior: 'smooth' }));
  cards.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { cards.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });

  // ---------- the scene ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  const scene = new THREE.Scene();
  // far land fades into a light haze, so there is no empty sky at the edge of the map
  const HAZE = new THREE.Color('#c3c8b4');
  scene.background = HAZE;
  scene.fog = new THREE.Fog(HAZE, 1400, 3400);
  const camera = new THREE.PerspectiveCamera(45, 1, 0.5, 4000);
  scene.add(new THREE.HemisphereLight('#fff6e0', '#4a5a3a', 1.3));
  const sun = new THREE.DirectionalLight('#fff0d0', 2.2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun, sun.target);

  // the area to show: one piece of your land (the one you stand on or nearest you), with a plot of
  // room around it, on even plots so the map around fits. Land in several places is shown a piece
  // at a time, and "Your other land" moves to the next piece.
  const lands = landGroups(mineOf(), opts.near);
  const gi = Math.min(lands.length - 1, opts.group || 0);
  const mine = lands[gi];
  // plots here that aren't flat yet: a button to clear and flatten them (in the Land window, all chosen)
  const bumpy = mine.filter((p) => p.flat == null);
  if (bumpy.length && opts.onFlatten) root.querySelector('.bv-close').insertAdjacentHTML('beforebegin', `<button type="button" class="bv-walk bv-flatten" data-bv="flatten" title="Clear and flatten your land here, so you can build on it">Flatten land (${bumpy.length} plot${bumpy.length === 1 ? '' : 's'})</button>`);
  if (lands.length > 1) root.querySelector('.bv-close').insertAdjacentHTML('beforebegin', `<button type="button" class="bv-walk" data-bv="other" title="Your land lies in ${lands.length} places: go to the next one">Your other land (${gi + 1} of ${lands.length})</button>`);
  const even = (v, up) => (up ? Math.ceil(v / 2) : Math.floor(v / 2)) * 2;
  let x0 = Math.min(...mine.map((p) => p.ix)) - 1, x1 = Math.max(...mine.map((p) => p.ix)) + 2;
  let z0 = Math.min(...mine.map((p) => p.iz)) - 1, z1 = Math.max(...mine.map((p) => p.iz)) + 2;
  // where the camera looks first: the middle of this land, or for a very big land the plot nearest you
  const near = opts.near && gi === 0 ? mine.reduce((a, p) => (Math.hypot((p.ix + 0.5) * PLOT - opts.near.x, (p.iz + 0.5) * PLOT - opts.near.z) < Math.hypot((a.ix + 0.5) * PLOT - opts.near.x, (a.iz + 0.5) * PLOT - opts.near.z) ? p : a)) : null;
  const span = Math.max(x1 - x0, z1 - z0) * PLOT;
  const look = span > 300 && near ? { x: (near.ix + 0.5) * PLOT, z: (near.iz + 0.5) * PLOT } : { x: (x0 + x1 - 1) / 2 * PLOT, z: (z0 + z1 - 1) / 2 * PLOT };
  // very wide lands show the part round where you look first (you can still pan)
  const MAXP = 40;
  if (x1 - x0 > MAXP) { const c = Math.round(look.x / PLOT); x0 = c - MAXP / 2; x1 = c + MAXP / 2; }
  if (z1 - z0 > MAXP) { const c = Math.round(look.z / PLOT); z0 = c - MAXP / 2; z1 = c + MAXP / 2; }
  x0 = even(x0); z0 = even(z0); x1 = even(x1, true); z1 = even(z1, true);
  const W = (x1 - x0) * PLOT, D = (z1 - z0) * PLOT;
  // land that isn't yours is drawn in the world map's own colours, sea at the water's level
  const s0 = {};
  const mapMeshes = []; // the ground and the map round it, freed when the Builder View closes
  const mapGround = (x, z, col) => {
    sample(x, z, s0);
    const [r, g, b] = colourOf(s0);
    col.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
    return Math.max(s0.h, s0.water);
  };
  const ground = (() => {
    const seg = Math.min(200, Math.round(Math.max(W, D) / 4)); // a point every 4 m, the grid digging uses
    const geo = new THREE.PlaneGeometry(W, D, seg, seg);
    geo.rotateX(-Math.PI / 2);
    geo.translate(x0 * PLOT + W / 2, 0, z0 * PLOT + D / 2);
    const pos = geo.attributes.position, colors = [];
    const owner = new Map(plots.map((p) => [`${p.ix},${p.iz}`, p]));
    const col = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const p = owner.get(`${Math.floor(x / PLOT)},${Math.floor(z / PLOT)}`);
      if (p) { pos.setY(i, heightAt(x, z)); col.set(!p.mine ? '#a8584a' : p.flat != null ? '#c9a24e' : '#b07a3a'); } else pos.setY(i, mapGround(x, z, col));
      colors.push(col.r, col.g, col.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
    const m = new THREE.Mesh(geo, mat);
    m.receiveShadow = true;
    // a skirt hanging down from the edge, so no crack of sky shows where the map around meets it
    const n = seg + 1, edge = [];
    for (let i = 0; i < n; i++) edge.push(i);
    for (let i = 1; i < n; i++) edge.push(i * n + n - 1);
    for (let i = n - 2; i >= 0; i--) edge.push((n - 1) * n + i);
    for (let i = n - 2; i >= 0; i--) edge.push(i * n);
    const sp = [], sc = [];
    for (let k = 1; k < edge.length; k++) {
      for (const [i, down] of [[edge[k - 1], 0], [edge[k - 1], 1], [edge[k], 0], [edge[k], 0], [edge[k - 1], 1], [edge[k], 1]]) {
        sp.push(pos.getX(i), pos.getY(i) - down * 60, pos.getZ(i));
        sc.push(colors[i * 3], colors[i * 3 + 1], colors[i * 3 + 2]);
      }
    }
    const skirt = new THREE.BufferGeometry();
    skirt.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    skirt.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
    skirt.computeVertexNormals();
    m.add(new THREE.Mesh(skirt, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide })));
    mapMeshes.push(m, m.children[0]);
    return m;
  })();
  scene.add(ground);
  // after digging, the ground on your land is worked out again
  function refreshGround() {
    const pos = ground.geometry.attributes.position;
    const own = new Set(plots.map((p) => `${p.ix},${p.iz}`));
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); if (own.has(`${Math.floor(x / PLOT)},${Math.floor(z / PLOT)}`)) pos.setY(i, heightAt(x, z)); }
    pos.needsUpdate = true;
    ground.geometry.computeVertexNormals();
  }

  // the map all round your land (instead of empty sky), 40 m squares out to the haze. It is worked
  // out a few rows a frame, so opening the Builder View never stutters, and leaves a hole where
  // your land is drawn up close.
  const AROUND = 3600, STEP = PLOT * 2;
  const surround = (() => {
    const cx = (x0 + x1) / 2 * PLOT, cz = (z0 + z1) / 2 * PLOT;
    const ax = Math.floor((cx - AROUND) / STEP) * STEP, az = Math.floor((cz - AROUND) / STEP) * STEP;
    const n = Math.ceil((AROUND * 2) / STEP) + 1;
    const pos = new Float32Array(n * n * 3), colors = new Float32Array(n * n * 3);
    const col = new THREE.Color();
    let row = 0, mesh = null;
    return function step(budget = 4) {
      if (mesh) return;
      const t0 = performance.now();
      while (row < n && performance.now() - t0 < budget) {
        for (let c = 0; c < n; c++) {
          const x = ax + c * STEP, z = az + row * STEP, i = (row * n + c) * 3;
          pos[i] = x; pos[i + 2] = z; pos[i + 1] = mapGround(x, z, col);
          colors[i] = col.r; colors[i + 1] = col.g; colors[i + 2] = col.b;
        }
        row++;
      }
      if (row < n) return;
      // two triangles per square, except the squares your land covers
      const idx = [];
      for (let r = 0; r < n - 1; r++) {
        for (let c = 0; c < n - 1; c++) {
          const x = ax + c * STEP, z = az + r * STEP;
          if (x >= x0 * PLOT && x < x1 * PLOT && z >= z0 * PLOT && z < z1 * PLOT) continue;
          const a = r * n + c;
          idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
      mesh.receiveShadow = true;
      mapMeshes.push(mesh);
      scene.add(mesh);
    };
  })();

  // the 4 m grid over your levelled plots, at the storey you're working on
  let gridLines = null;
  function drawGrid() {
    if (gridLines) scene.remove(gridLines);
    const pts = [];
    for (const p of mineOf()) {
      if (p.flat == null) continue;
      const y = storeyY(p.flat, level) + 0.03;
      for (let i = 0; i <= PLOT / CELL; i++) {
        const a = p.ix * PLOT + i * CELL, b = p.iz * PLOT + i * CELL;
        pts.push(a, y, p.iz * PLOT, a, y, (p.iz + 1) * PLOT, p.ix * PLOT, y, b, (p.ix + 1) * PLOT, y, b);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    gridLines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: level ? '#2a6dff' : '#fff6d0', transparent: true, opacity: 0.55 }));
    scene.add(gridLines);
  }

  // ---------- state ----------
  let tab = 'ready', choice = 'hut', piece = 'foundation', level = 0, turn = 0;
  let shape = 'one', fill = true; // pieces: one at a time, or dragged out as a shape (floors filled in or not)
  let drag = null;        // a shape being pulled out: { a, b, sig, fit }
  // a nation's founder drawing walls (Walls and fences): pick the kind of wall, then its material,
  // then a shape (or draw it by hand) and pull it out
  let walls = false, wallShape = 'square', wallStyle = 'castle', wallMat = 'stone', wallStep = 'style';
  // a ready building: pick the design, then its material, then its size, then place it
  let step = 'design', mat = 'wood', size = 0;
  // digging a trench or hole: how deep, what lies between a shallow and a deep part, and how wide
  let digDepth = 3, digEdge = 'sheer', digWide = false;
  let section = { ready: 0, pieces: 0 }; // which section of buildings or pieces is showing
  let plan = [];          // pieces waiting to be paid for
  let removing = new Set(); // keys of built pieces marked to come down
  let offer = null;       // a ready building placed and waiting for "build now" or "hire"
  let hover = null;       // the piece (or building) under the pointer
  let busy = false;
  const ruler = () => isRuler(mineOf());
  const groundOk = (ix, iz) => { const p = plots.find((q) => q.mine && q.ix === ix && q.iz === iz); return p?.flat != null; };
  const flatAt = (ix, iz) => plots.find((q) => q.ix === ix && q.iz === iz)?.flat ?? heightAt((ix + 0.5) * PLOT, (iz + 0.5) * PLOT);
  const flatOf = (p) => { const h = homePlot(p, groundOk) || homePlot(p, () => true); return flatAt(h.ix, h.iz); };
  const builtPieces = () => mineOf().flatMap((p) => p.pieces || []);
  const say = (t) => { $('.bv-msg').textContent = t || ''; };
  // only the ruler's buildings are shut: what you haven't discovered yet a hired builder can still raise
  const designLocked = (id) => BUILDINGS[id].ruler && !ruler();
  const wallLacks = (id) => [...new Set(WALL_STYLES[id].rows.map((t) => PIECES[t].know).filter((k) => k && !opts.known().includes(k)))];

  // ---------- drawing what's built, the plan and the ghost ----------
  let builtGroup = null, planGroup = null, ghostGroup = null;
  function drawBuilt() {
    if (builtGroup) scene.remove(builtGroup);
    builtGroup = new THREE.Group();
    for (const p of plots) {
      if (!p.pieces?.length || p.flat == null) continue;
      const g = buildPieces(p.pieces, () => p.flat);
      g.userData.mine = p.mine;
      builtGroup.add(g);
    }
    // pieces marked for removal glow orange
    if (removing.size) builtGroup.add(buildPieces(builtPieces().filter((q) => removing.has(pieceKey(q))), flatOf, { look: LOOKS.remove }));
    scene.add(builtGroup);
  }
  function drawPlan() {
    if (planGroup) scene.remove(planGroup);
    planGroup = buildPieces(plan, flatOf, { look: LOOKS.plan });
    scene.add(planGroup);
  }
  function drawGhost(pieces, ok) {
    if (ghostGroup) scene.remove(ghostGroup);
    ghostGroup = pieces ? buildPieces(pieces, flatOf, { look: ok ? LOOKS.ok : LOOKS.bad }) : null;
    if (ghostGroup) scene.add(ghostGroup);
  }

  // would this go up? (the same rules the server uses)
  const check = (body) => applyBuild(mineOf().map((p) => ({ ...p, pieces: p.pieces || [] })), body, opts.cls, Date.now(), opts.known());

  // ---------- the panel ----------
  function drawPanel() {
    $('.bv-coins').textContent = `${money(opts.coins())}`;
    for (const b of root.querySelectorAll('[data-tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
    const builder = opts.cls === 'builder', known = opts.known();
    // "build it now" needs the know-how; while you lack it only hiring is open
    const selfButton = (lacks, cost) => `<button type="button" class="${builder && !lacks.length ? 'gold-button' : ''}" data-bv="self" ${busy || lacks.length ? 'disabled' : ''}>${lacks.length ? `Build it yourself: ${lockText(lacks, known)}` : `${builder ? 'Build it now (Builder price)' : 'Build it now yourself'}: ${money(cost)}`}</button>`;
    const downCost = removeCost(builtPieces().filter((q) => removing.has(pieceKey(q))), opts.cls);
    const planCost = piecesCost(plan, opts.cls) + downCost;
    const groups = tab === 'ready' ? BUILDING_GROUPS : tab === 'pieces' ? PIECE_GROUPS : null;
    $('.bv-tools').innerHTML = `
      ${groups ? `<span class="bv-sections">${groups.map(([name], i) => `<button type="button" class="bv-section${section[tab] === i ? ' on' : ''}" data-section="${i}">${esc(name)}</button>`).join('')}</span>` : ''}
      ${tab === 'pieces' || tab === 'remove' ? `<span class="bv-level">Storey <button type="button" data-bv="down" aria-label="Down a storey" ${level ? '' : 'disabled'}>−</button> <b>${level + 1}</b> <button type="button" data-bv="up" aria-label="Up a storey" ${level < MAX_LEVEL ? '' : 'disabled'}>+</button></span>` : ''}
      ${(tab === 'ready' && !walls && step === 'place') || tab === 'pieces' ? `<button type="button" data-bv="turn">Turn <kbd>R</kbd></button>` : ''}
      ${tab === 'ready' && walls && wallStep === 'draw' ? `<span class="bv-shapes" role="radiogroup" aria-label="Wall shape">${WALL_SHAPES.map((id) => { const name = shapeName(id); return `<button type="button" role="radio" aria-checked="${wallShape === id}" class="bv-shape${wallShape === id ? ' on' : ''}" data-wshape="${id}" title="${name}" aria-label="${name}">${shapeIcon(id)}</button>`; }).join('')}</span>` : ''}
      ${tab === 'pieces' ? `<span class="bv-shapes" role="radiogroup" aria-label="Shape">${SHAPES.map(([id, , name]) => `<button type="button" role="radio" aria-checked="${shape === id}" class="bv-shape${shape === id ? ' on' : ''}" data-shape="${id}" title="${name}" aria-label="${name}">${shapeIcon(id)}</button>`).join('')}${PIECES[piece].on === 'cell' && shape !== 'one' && shape !== 'line' ? `<button type="button" class="bv-shape bv-fill${fill ? ' on' : ''}" data-bv="fill" aria-pressed="${fill}">${fill ? 'Filled' : 'Outline'}</button>` : ''}</span>` : ''}
      ${tab === 'dig' ? `<span class="bv-level">Depth <button type="button" data-bv="shallower" aria-label="Shallower" ${digDepth ? '' : 'disabled'}>−</button> <b>${digDepth ? `${digDepth} m` : 'Fill in'}</b> <button type="button" data-bv="deeper" aria-label="Deeper" ${digDepth < MAX_DEPTH ? '' : 'disabled'}>+</button></span>
        <span class="bv-shapes" role="radiogroup" aria-label="Between shallow and deep">${Object.entries(DIG_EDGES).map(([id, d]) => `<button type="button" role="radio" aria-checked="${digEdge === id}" class="bv-section${digEdge === id ? ' on' : ''}" data-digedge="${id}" title="${esc(d.text)}">${esc(d.name)}</button>`).join('')}</span>
        <button type="button" class="bv-section${digWide ? ' on' : ''}" data-bv="digwide" aria-pressed="${digWide}">${digWide ? 'Wide (12 m)' : 'Narrow (4 m)'}</button>` : ''}
      ${plan.length || removing.size ? `<span class="bv-plan">Plan: ${plan.length ? `${plan.length} piece${plan.length === 1 ? '' : 's'} · <b>${money((planCost - downCost))}</b>` : ''}${removing.size ? ` ${removing.size} to remove (${money(downCost)})` : ''}${plan.length && removing.size ? ` · total <b>${money(planCost)}</b>` : ''}</span>
        <button type="button" class="gold-button" data-bv="build" ${busy ? 'disabled' : ''}>Build</button>
        <button type="button" data-bv="clear">Clear plan</button>` : ''}`;
    if (offer?.dig) {
      const { dig, cost, points } = offer;
      $('.bv-cards').innerHTML = `
        <div class="bv-offer">
          <p>${dig.depth ? `Dig <b>${dig.depth} m</b> deep` : '<b>Fill it back in</b>'} along that line: ${points} spot${points === 1 ? '' : 's'} of ground${dig.depth ? `, ${esc(DIG_EDGES[dig.edge].name.toLowerCase())} where it meets what is dug already` : ''}.</p>
          <button type="button" class="gold-button" data-bv="dig" ${busy ? 'disabled' : ''}>${dig.depth ? 'Dig it' : 'Fill it in'}: ${money(cost)}</button>
          <button type="button" data-bv="cancel">Cancel</button>
          <p class="bv-hint">Priced by the ground moved: ${money(DIG_PRICE)} a metre for each spot${builder ? ' (half for a Builder)' : ', half for a Builder'}.</p>
        </div>`;
      return;
    }
    if (offer?.wall) {
      const { wall, fit } = offer;
      $('.bv-cards').innerHTML = `
        <div class="bv-offer">
          <p><b>${esc(wallName(wall))}</b> ${wall.kind === 'free' ? 'drawn by hand' : `in a ${esc(shapeName(wall.kind).toLowerCase())}`}: ${sizeText(wallSize(wall))}, ${fit.add.length} pieces.${fit.left ? ` ${fit.left} spot${fit.left === 1 ? ' is' : 's are'} left out (built on, or not your levelled land).` : ''} How do you want it built?</p>
          <button type="button" class="gold-button" data-bv="hire" ${busy ? 'disabled' : ''}>Hire builders (quest): ${money(wallCost(fit.add, opts.cls, 'hire', known))} <small>ready in ${minutesFor(fit.add.length)} min</small></button>
          ${selfButton(unknownFor(fit.add, known), wallCost(fit.add, opts.cls, 'self'))}
          <button type="button" data-bv="cancel">Cancel</button>
          <p class="bv-hint">${unknownFor(fit.add, known).length ? hireOnlyText(unknownFor(fit.add, known), known) : 'The bigger you draw it, and the finer its material, the more it costs. Nothing is paid until you choose.'}</p>
        </div>`;
      return;
    }
    if (offer) {
      const b = BUILDINGS[offer.type];
      const self = buildingCost(offer.type, opts.cls, 'self', offer.s, offer.m), hire = buildingCost(offer.type, opts.cls, 'hire', offer.s, offer.m, known);
      const lacks = buildingNeeds(offer.type, offer.s, offer.m).filter((k) => !known.includes(k));
      $('.bv-cards').innerHTML = `
        <div class="bv-offer">
          <p><b>${esc(b.name)}</b> (${esc(designText(offer.type, offer.s, offer.m))}) here. How do you want it built?</p>
          <button type="button" class="gold-button" data-bv="hire" ${busy ? 'disabled' : ''}>Hire a builder (quest): ${money(hire)} <small>ready in ${hireMinutes(offer.type, offer.s)} min</small></button>
          ${selfButton(lacks, self)}
          <button type="button" data-bv="cancel">Cancel</button>
          <p class="bv-hint">${lacks.length ? hireOnlyText(lacks, known) : builder ? 'As a Builder you raise ready buildings for less than hiring one.' : `Raising it yourself costs ${READY_MARKUP}× what a hired builder charges. A Builder pays far less.`}</p>
        </div>`;
      return;
    }
    // a card with a picture and the name: the rest shows once it is tapped
    const picCard = (name, pic, attr, on, locked) => `<button type="button" class="bv-card bv-pic${on ? ' on' : ''}${locked ? ' locked' : ''}" ${attr}>${picImg(...pic)}<b>${locked ? '🔒 ' : ''}${esc(name)}</b></button>`;
    // all about a ready design, shown once you tap it
    const designInfo = (id) => {
      const b = BUILDINGS[id], lacks = buildingNeeds(id, 0).filter((k) => !known.includes(k));
      const first = b.sizes[0].size, last = b.sizes.at(-1).size;
      const sizes = b.sizes.length > 1 ? `${b.sizes.length} sizes, ${first[0] * CELL} × ${first[1] * CELL} to ${last[0] * CELL} × ${last[1] * CELL} m` : `${first[0] * CELL} × ${first[1] * CELL} m`;
      return `<div class="bv-card bv-info on">${picImg(...buildingPic(id))}<b>${esc(b.name)}</b><small>${esc(b.text)}</small><small>${sizes}</small>
        <span>Hire: from ${money(Math.min(...b.mats.map((m) => buildingCost(id, opts.cls, 'hire', 0, m, known))))}</span>${b.mats.length > 1 ? `<small>${b.mats.map((m) => MATERIALS[m].name).join(', ')}</small>` : ''}
        ${b.ruler && !ruler() ? `<small class="bv-lock">🔒 ${RULER_TEXT}</small>` : lacks.length ? `<small class="bv-lock">${hireOnlyText(lacks, known)}</small>` : ''}</div>`;
    };
    const wallInfo = (id) => {
      const w = WALL_STYLES[id], lacks = wallLacks(id);
      return `<div class="bv-card bv-info on">${picImg(...wallPic(id))}<b>${esc(w.name)}</b><small>${esc(w.text)}</small>
        <span>Hire: from ${money(wallCost(w.rows.map((t) => ({ t })), opts.cls, 'hire', known))} per 4 m</span>${w.mats.length > 1 ? `<small>${w.mats.map((m) => MATERIALS[m].name).join(', ')}</small>` : ''}
        ${lacks.length ? `<small class="bv-lock">${hireOnlyText(lacks, known)}</small>` : ''}</div>`;
    };
    const back = (to, text) => `<button type="button" class="bv-card bv-back" ${to}><b>‹ Back</b><small>${text}</small></button>`;
    const matCard = (id, on, attr, price) => {
      const M = MATERIALS[id], lacks = M.know && !known.includes(M.know) ? [M.know] : [];
      return `<button type="button" class="bv-card${on ? ' on' : ''}" ${attr}><b>${esc(M.name)}</b><span>${price}</span><small>${esc(M.text)}</small>${lacks.length ? `<small class="bv-lock">${lockText(lacks, known)} to build yourself · hire only (+${FEE_PCT}%)</small>` : ''}</button>`;
    };
    if (tab === 'ready' && walls) {
      const st = WALL_STYLES[wallStyle];
      const per = (m) => `Hire: ${money(wallCost(st.rows.map((t) => ({ t, ...(m && m !== 'stone' && t !== 'palisade' ? { m } : {}) })), opts.cls, 'hire', known))} per 4 m`;
      if (!ruler()) {
        $('.bv-cards').innerHTML = back('data-walls="off"', 'To the walls and fences') + `<div class="bv-card bv-info on">${picImg(...wallPic('castle', true))}<b>Walls round your city</b><small>Pick the wall and its material, then pull out a ready shape (square, circle, hexagon, star...) or draw it by hand along any path. The price grows with its size.</small><small class="bv-lock">🔒 ${RULER_TEXT}</small></div>`;
      } else if (wallStep === 'material') {
        $('.bv-cards').innerHTML = back('data-wstep="style"', 'Other kinds of wall') + wallInfo(wallStyle) + st.mats.map((id) => matCard(id, wallMat === id, `data-wmat="${id}"`, per(id))).join('');
      } else if (wallStep === 'draw') {
        $('.bv-cards').innerHTML = back(`data-wstep="${st.mats.length > 1 ? 'material' : 'style'}"`, st.mats.length > 1 ? 'Another material' : 'Other kinds of wall')
          + `<div class="bv-card on"><b>${esc(wallName({ style: wallStyle, m: wallMat }))}</b><span>${per(wallMat)}</span><small>${wallShape === 'free' ? 'Press on your land and drag along where the wall goes. A great gate goes in halfway along.' : `Pick a shape above, press on your land and pull it out as big as you want. A great gate goes in the south side.`}</small></div>`;
      } else {
        $('.bv-cards').innerHTML = back('data-walls="off"', 'To the walls and fences') + Object.entries(WALL_STYLES).map(([id, w]) => picCard(w.name, wallPic(id), `data-wstyle="${id}"`, wallStyle === id, false)).join('');
      }
    } else if (tab === 'ready' && step !== 'design') {
      const b = BUILDINGS[choice];
      const price = (s, m) => `Hire: ${money(buildingCost(choice, opts.cls, 'hire', s, m, known))} · ${builder ? 'Builder' : 'Yourself'}: ${buildingNeeds(choice, s, m).some((k) => !known.includes(k)) ? '🔒 hire only' : money(buildingCost(choice, opts.cls, 'self', s, m))}`;
      if (step === 'info') {
        $('.bv-cards').innerHTML = back('data-step="design"', `Other ${esc(BUILDING_GROUPS[section.ready][0].toLowerCase())}`) + designInfo(choice);
      } else if (step === 'material') {
        $('.bv-cards').innerHTML = back('data-step="design"', `Other ${esc(BUILDING_GROUPS[section.ready][0].toLowerCase())}`) + designInfo(choice) + b.mats.map((id) => matCard(id, mat === id, `data-mat="${id}"`, price(size, id))).join('');
      } else if (step === 'size') {
        $('.bv-cards').innerHTML = back(`data-step="${b.mats.length > 1 ? 'material' : 'design'}"`, b.mats.length > 1 ? 'Another material' : 'Other designs') + (b.mats.length > 1 ? '' : designInfo(choice)) + b.sizes.map((o, i) => {
          const [w, d] = o.size;
          return `<button type="button" class="bv-card${size === i ? ' on' : ''}" data-size="${i}"><b>${sizeName(choice, i)}</b><small>${w * CELL} × ${d * CELL} m · ${storeys(choice, i)}</small><span>${price(i, mat)}</span></button>`;
        }).join('');
      } else {
        const [w, d] = buildingSize(choice, 0, size);
        $('.bv-cards').innerHTML = back(`data-step="${b.sizes.length > 1 ? 'size' : b.mats.length > 1 ? 'material' : 'design'}"`, b.sizes.length > 1 ? 'Another size' : b.mats.length > 1 ? 'Another material' : 'Other designs')
          + `<div class="bv-card on"><b>${esc(b.name)}</b><small>${esc(designText(choice, size, mat))} · ${w * CELL} × ${d * CELL} m</small><span>${price(size, mat)}</span><small>Tap your land to place it. Turn it with R.</small></div>`
          + (b.mats.length > 1 ? `<button type="button" class="bv-card" data-step="material"><b>Material</b><small>${esc(MATERIALS[mat].name)}: change it</small></button>` : '')
          + (b.sizes.length > 1 ? `<button type="button" class="bv-card" data-step="size"><b>Size</b><small>${sizeName(choice, size)}: change it</small></button>` : '');
      }
    } else if (tab === 'ready') {
      const drawnWalls = BUILDING_GROUPS[section.ready][0] === 'Walls and fences' ? picCard('Walls round your city', wallPic('castle', true), 'data-walls="on"', false, !ruler()) : '';
      $('.bv-cards').innerHTML = drawnWalls + BUILDING_GROUPS[section.ready][1].map((id) => picCard(BUILDINGS[id].name, buildingPic(id), `data-pick="${id}"`, choice === id, designLocked(id))).join('');
    } else if (tab === 'pieces') {
      // a piece you haven't discovered is locked; one you can't even picture yet has no name
      $('.bv-cards').innerHTML = PIECE_GROUPS[section.pieces][1].map((id) => {
        const know = PIECES[id].know, locked = know && !known.includes(know);
        if (locked) return `<button type="button" class="bv-card" disabled><b>${inSight(know, known) ? PIECES[id].name : '❓ Unknown'}</b><small>${lockText([know], known)}</small></button>`;
        return `<button type="button" class="bv-card${piece === id ? ' on' : ''}" data-piece="${id}">
          <b>${PIECES[id].name}</b><span>${money(Math.round(PIECES[id].price * (builder ? 0.6 : 1)))}</span><small>${PIECES[id].text}</small></button>`;
      }).join('');
    } else if (tab === 'discover') {
      const built = builtPieces().length;
      $('.bv-cards').innerHTML = DISCOVERY_IDS.map((id) => {
        const d = DISCOVERIES[id];
        if (known.includes(id)) return `<div class="bv-card bv-known"><b>${d.icon} ${d.name}</b><span>✓ Discovered</span><small>${d.text}</small></div>`;
        if (!inSight(id, known)) return '<div class="bv-card bv-mystery"><b>❓ Unknown</b><small>Something nobody has shown you. Discover the basics first.</small></div>';
        const parts = d.cost.map(([item, n]) => `<i class="${opts.count(item) >= n ? 'ok' : 'short'}">${ITEMS[item].icon} ${n} ${ITEMS[item].name} (${Math.min(opts.count(item), n)}/${n})</i>`).join('');
        return `<button type="button" class="bv-card" data-discover="${id}"><b>${d.icon} ${d.name}</b><small>${d.text}</small>
          <small class="bv-needs"><i class="${built >= d.built ? 'ok' : 'short'}">🏗️ ${d.built} pieces built (${Math.min(built, d.built)}/${d.built})</i>${parts}</small>
          <span>Try the experiment</span></button>`;
      }).join('');
    } else if (tab === 'dig') {
      $('.bv-cards').innerHTML = `<p class="bv-hint">Press on your land and drag a line where the trench goes, then let go to see the price. Choose the depth first. To make part of it deeper, draw again over that part with a bigger depth: <b>Sheer drop</b> makes the deep part drop straight down, <b>Slope down</b> makes the ground slope down to it. Depth 0 fills it back in. Nothing can be built over a hole, and you can only dig on your own land.</p>`;
    } else {
      $('.bv-cards').innerHTML = '<p class="bv-hint">Tap a piece you built to mark it for removal (tap again to keep it), then press Build. Taking pieces down costs about a third of their build price. Pieces holding others up can only come down with them.</p>';
    }
  }

  // ---------- pointer: which cell, edge or corner ----------
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const avgFlat = mine.reduce((a, p) => a + (p.flat ?? heightAt((p.ix + 0.5) * PLOT, (p.iz + 0.5) * PLOT)), 0) / mine.length;
  function spotAt(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    // aim at the floor of the storey you're on, on the plot under the pointer
    let y = avgFlat + 0.3 + level * STOREY, hit = new THREE.Vector3();
    for (let i = 0; i < 2; i++) {
      if (!ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), hit)) return null;
      y = storeyY(flatAt(Math.floor(hit.x / PLOT), Math.floor(hit.z / PLOT)), level);
    }
    return { u: hit.x / CELL, v: hit.z / CELL };
  }
  // the chosen piece at a spot ({ x, z } for cells and corners, with e for edges)
  function pieceOn({ x, z, e }) {
    const on = PIECES[piece].on;
    if (on === 'cell') return { t: piece, x, z, l: piece === 'foundation' ? 0 : piece === 'floor' ? Math.max(1, level) : level, ...(piece === 'stairs' || piece === 'roof' ? { r: turn } : {}) };
    return on === 'edge' ? { t: piece, x, z, l: level, e } : { t: piece, x, z, l: level };
  }
  function pieceAt(s) {
    const cx = Math.floor(s.u), cz = Math.floor(s.v);
    const on = PIECES[piece].on;
    if (on === 'cell') return pieceOn({ x: cx, z: cz });
    if (on === 'corner') return pieceOn({ x: Math.round(s.u), z: Math.round(s.v) });
    const fx = s.u - cx, fz = s.v - cz;
    const d = [[fz, cx, cz, 'n'], [1 - fz, cx, cz + 1, 'n'], [fx, cx, cz, 'w'], [1 - fx, cx + 1, cz, 'w']].sort((a, b) => a[0] - b[0])[0];
    return pieceOn({ x: d[1], z: d[2], e: d[3] });
  }
  // A dragged shape: every piece along it that can go up. Spots already built or planned, off your
  // levelled land, or with nothing to hold them up are left out (the same rules the server uses).
  function shapeFit(a, b) {
    const taken = new Set([...builtPieces().filter((q) => !removing.has(pieceKey(q))), ...plan].map(pieceKey));
    let all = shapeSpots(shape, a, b, PIECES[piece].on, fill).map(pieceOn);
    const many = all.length > MAX_SHAPE;
    if (many) all = all.slice(0, MAX_SHAPE);
    let ok = all.filter((p) => !taken.has(pieceKey(p)) && homePlot(p, groundOk));
    let why = ok.length < all.length ? 'Some spots are built on already or not on your levelled land.' : '';
    for (let i = 0; i < 8 && ok.length; i++) {
      const r = check({ add: [...plan, ...ok], remove: [...removing] });
      if (!r.error) break;
      if (!r.falls) { why = r.error; ok = []; break; }
      const falls = new Set(r.falls);
      ok = ok.filter((p) => !falls.has(pieceKey(p)));
      why = 'Some pieces would have nothing holding them up.';
    }
    if (plan.length + ok.length > 500) { ok = ok.slice(0, Math.max(0, 500 - plan.length)); why = 'A plan holds up to 500 pieces. Build these first, then draw more.'; }
    const okKeys = new Set(ok.map(pieceKey));
    return { ok, bad: all.filter((p) => !okKeys.has(pieceKey(p))), why: many ? `A shape can have up to ${MAX_SHAPE} pieces.` : why };
  }
  // draw the shape under your finger: green where pieces go, red where they can't
  let shapeQueued = false;
  function dragTo(e) {
    const s = spotAt(e);
    if (!s || !drag) return;
    drag.b = s;
    // drawing a wall by hand: a new point every cell and a half or so along the way
    if (drag.path) {
      const last = drag.path[drag.path.length - 1];
      if (Math.hypot(s.u - last.u, s.v - last.v) < 1.5) return;
      if (drag.path.length >= (tab === 'dig' ? MAX_DIG_PATH : MAX_PATH)) { say(`That's as long as one wall can be drawn. Let go, then draw the next part.`); return; }
      drag.path.push(s);
    }
    if (shapeQueued) return;
    shapeQueued = true;
    requestAnimationFrame(() => {
      shapeQueued = false;
      if (!drag) return;
      if (tab === 'dig') { dragDig(); return; }
      if (walls) { dragWall(); return; }
      const spots = shapeSpots(shape, drag.a, drag.b, PIECES[piece].on, fill);
      const sig = spots.map((q) => `${q.x},${q.z}${q.e || ''}`).join(';');
      if (sig === drag.sig) return;
      drag.sig = sig;
      drag.fit = shapeFit(drag.a, drag.b);
      if (ghostGroup) scene.remove(ghostGroup);
      ghostGroup = new THREE.Group();
      if (drag.fit.ok.length) ghostGroup.add(buildPieces(drag.fit.ok, flatOf, { look: LOOKS.ok }));
      if (drag.fit.bad.length) ghostGroup.add(buildPieces(drag.fit.bad, flatOf, { look: LOOKS.bad }));
      scene.add(ghostGroup);
      const cost = piecesCost(drag.fit.ok, opts.cls);
      say(`${SHAPES.find(([id]) => id === shape)[2]}: ${drag.fit.ok.length} ${PIECES[piece].name.toLowerCase()} piece${drag.fit.ok.length === 1 ? '' : 's'} (${money(cost)}). Let go to add ${drag.fit.ok.length === 1 ? 'it' : 'them'} to the plan.${drag.fit.why ? ` ${drag.fit.why}` : ''}`);
    });
  }
  // a wall being pulled out: only its ground storey is drawn while you pull (a whole city wall is
  // thousands of pieces); the full wall shows once you let go
  const wallOf = (d) => (wallShape === 'free' ? { kind: 'free', path: d.path, style: wallStyle, m: wallMat } : { kind: wallShape, style: wallStyle, m: wallMat, a: d.a, b: d.b });
  const sizeText = ({ round, area }) => (area ? `${round.toLocaleString()} m round, closing in ${area >= 10000 ? `${(area / 10000).toFixed(1)} ha` : `${area.toLocaleString()} m²`}` : `${round.toLocaleString()} m long`);
  function dragWall() {
    const fit = fitWall(mineOf(), wallOf(drag));
    const sig = fit.error || `${fit.add.length}/${fit.all.length}:${fit.all.filter((p) => !p.l).map((p) => `${p.x},${p.z}${p.e || ''}`).join(';')}`;
    if (sig === drag.sig) return;
    drag.sig = sig;
    drag.fit = fit;
    if (ghostGroup) scene.remove(ghostGroup);
    ghostGroup = new THREE.Group();
    if (!fit.error) {
      const ok = new Set(fit.add.map(pieceKey));
      const ground = fit.all.filter((p) => !p.l);
      ghostGroup.add(buildPieces(ground.filter((p) => ok.has(pieceKey(p))), flatOf, { look: LOOKS.ok }));
      ghostGroup.add(buildPieces(ground.filter((p) => !ok.has(pieceKey(p))), flatOf, { look: LOOKS.bad }));
    }
    scene.add(ghostGroup);
    if (fit.error) { say(fit.error); return; }
    const w = wallOf(drag);
    say(`${wallName(w)}, ${wallShape === 'free' ? 'drawn by hand' : shapeName(wallShape).toLowerCase()}: ${sizeText(wallSize(w))}. ${fit.add.length} pieces · hire ${money(wallCost(fit.add, opts.cls, 'hire'))}. Let go to see the price and choose.${fit.left ? ` Red spots are left out.` : ''}`);
  }
  function dropWall() {
    const d = drag;
    drag = null;
    drawGhost(null);
    const fit = d?.fit;
    if (!fit || fit.error || !fit.add.length) { say(fit?.error || 'None of that wall is on your own levelled, empty land. Draw it over your land.'); return; }
    const r = check({ wall: { ...wallOf(d), how: 'hire' } });
    if (r.error) { say(r.error); return; }
    offer = { wall: wallOf(d), fit };
    drawGhost(fit.add, true);
    drawPanel();
    say('Here is your wall. Hire builders or build it now, or cancel and draw it again.');
  }
  // a line being dug: posts going down as deep as it will be dug, green on your land, red off it
  const digBody = (d) => ({ path: d.path, depth: digDepth, edge: digEdge, wide: digWide });
  const digOf = () => mineOf().map((p) => ({ ...p, pieces: p.pieces || [] }));
  function dragDig() {
    const line = digLine(drag.path, digWide);
    const sig = `${line.length}:${line.at(-1)?.i},${line.at(-1)?.j}`;
    if (sig === drag.sig) return;
    drag.sig = sig;
    const own = new Set(mineOf().map((p) => `${p.ix},${p.iz}`));
    if (ghostGroup) scene.remove(ghostGroup);
    ghostGroup = new THREE.Group();
    const h = Math.max(0.6, digDepth);
    for (const [ok, list] of [[true, line.filter((q) => own.has(`${Math.floor(q.i * CELL / PLOT)},${Math.floor(q.j * CELL / PLOT)}`))], [false, line.filter((q) => !own.has(`${Math.floor(q.i * CELL / PLOT)},${Math.floor(q.j * CELL / PLOT)}`))]]) {
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(digPost, ok ? LOOKS.ok : LOOKS.bad, list.length);
      const m4 = new THREE.Matrix4();
      list.forEach((q, n) => { const x = q.i * CELL, z = q.j * CELL; mesh.setMatrixAt(n, m4.makeScale(1, h, 1).setPosition(x, heightAt(x, z) - h / 2 + 0.3, z)); });
      ghostGroup.add(mesh);
    }
    scene.add(ghostGroup);
    const r = planDig(digOf(), digBody(drag), opts.cls);
    say(r.error || `${digDepth ? `${digDepth} m deep` : 'Filling in'}: ${money(r.cost)}. Let go to see it and choose.`);
  }
  function dropDig() {
    const d = drag;
    drag = null;
    drawGhost(null);
    if (!d?.path) return;
    const body = digBody(d);
    const r = planDig(digOf(), body, opts.cls);
    if (r.error) { say(r.error); return; }
    offer = { dig: body, cost: r.cost, points: r.points };
    drawPanel();
    say('Dig it, or cancel and draw the line again.');
  }
  function dropShape() {
    if (tab === 'dig') { dropDig(); return; }
    if (walls) { dropWall(); return; }
    const fit = drag?.fit;
    drag = null;
    drawGhost(null);
    if (!fit?.ok.length) { say(fit?.why || 'Press and pull across your land to draw the shape.'); return; }
    plan.push(...fit.ok);
    drawPlan(); drawPanel();
    say(`${fit.ok.length} added. ${plan.length} in the plan. Draw more, then press Build.${fit.bad.length ? ` ${fit.bad.length} left out: ${fit.why}` : ''}`);
  }
  function buildingAt(s) {
    const [w, d] = buildingSize(choice, turn, size);
    return { type: choice, x: Math.round(s.u - w / 2), z: Math.round(s.v - d / 2), r: turn, s: size, m: mat };
  }
  function pickBuilt(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    const hits = ray.intersectObjects(builtGroup.children.filter((g) => g.userData.mine), true);
    return hits.find((h) => h.object.userData.piece)?.object.userData.piece || null;
  }

  function hoverAt(e) {
    if (offer || busy || tab === 'discover' || (tab === 'ready' && (walls || step !== 'place'))) return;
    if (tab === 'remove') { hover = pickBuilt(e); drawGhost(hover ? [hover] : null, false); return; }
    const s = spotAt(e);
    if (!s) { drawGhost(null); return; }
    if (tab === 'ready') {
      const b = buildingAt(s);
      const sig = JSON.stringify(b);
      if (hover?.sig === sig) return;
      const pieces = placeBuilding(b.type, b.x, b.z, b.r, b.s, b.m);
      const r = check({ building: { ...b, how: 'hire' } });
      hover = { sig, b, ok: !r.error, why: r.error };
      drawGhost(pieces, !r.error);
      say(r.error || `${BUILDINGS[b.type].name}: tap to place it.`);
    } else {
      const p = pieceAt(s);
      const sig = pieceKey(p) + p.t + (p.r ?? '');
      if (hover?.sig === sig) return;
      const r = check({ add: [...plan, p], remove: [...removing] });
      hover = { sig, p, ok: !r.error, why: r.error };
      drawGhost([p], !r.error);
      say(r.error ? r.error : `${PIECES[p.t].name}: tap to add it to the plan.`);
    }
  }
  function tapAt(e) {
    if (offer || busy || tab === 'discover') return;
    hover = null;
    hoverAt(e);
    if (tab === 'remove') {
      const p = pickBuilt(e);
      if (!p) return;
      const k = pieceKey(p);
      if (removing.has(k)) removing.delete(k); else removing.add(k);
      const r = check({ add: plan, remove: [...removing] });
      if (r.error) { removing.delete(k); say('That piece holds others up. Remove what stands on it first.'); }
      else say(removing.has(k) ? `${PIECES[p.t].name} marked to come down. Press Build to remove it.` : 'Kept.');
      drawBuilt(); drawPanel(); return;
    }
    if (!hover?.ok) return;
    if (tab === 'ready') { offer = hover.b; drawGhost(placeBuilding(offer.type, offer.x, offer.z, offer.r, offer.s, offer.m), true); drawPanel(); return; }
    plan.push(hover.p);
    hover = null;
    drawGhost(null); drawPlan(); drawPanel();
    say(`${plan.length} in the plan. Keep adding, then press Build.`);
  }

  async function commit(body, okText) {
    busy = true; drawPanel();
    try {
      plots = await opts.build(body);
      plan = []; removing = new Set(); offer = null; hover = null;
      drawBuilt(); drawPlan(); drawGhost(null);
      say(okText);
    } catch (err) { say(err.message); }
    busy = false; drawPanel();
  }

  // ---------- camera: drag to turn, scroll or pinch to zoom, right-drag or two fingers to move ----------
  // the camera starts close over your land, near enough to see what you build
  const target = new THREE.Vector3(look.x, avgFlat, look.z);
  let yaw = 0.7, pitch = 0.9, dist = Math.min(240, Math.max(45, span * 0.8));
  const sc = {};
  function place() {
    camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * dist, target.y + Math.sin(pitch) * dist, target.z + Math.cos(yaw) * Math.cos(pitch) * dist);
    // never down inside a hill (the ground can't be seen from underneath)
    sample(camera.position.x, camera.position.z, sc);
    camera.position.y = Math.max(camera.position.y, Math.max(sc.h, sc.water) + 4);
    camera.lookAt(target);
    sun.position.set(target.x + 60, target.y + 120, target.z + 40);
    sun.target.position.copy(target);
    const s = Math.min(300, dist);
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, far: 600 });
    sun.shadow.camera.updateProjectionMatrix();
  }
  const pts = new Map();
  let downAt = null, pinch = 0, twist = null, moved = 0;
  const drawing = () => ((tab === 'pieces' && shape !== 'one') || (tab === 'ready' && walls && wallStep === 'draw') || tab === 'dig') && !offer && !busy;
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY, e.button]); downAt = [e.clientX, e.clientY]; moved = 0;
    // with a shape picked, one finger (or the left button) pulls the shape out; a second finger moves the view instead
    if (pts.size === 1 && e.button === 0 && !e.shiftKey && drawing()) { const a = spotAt(e); drag = a ? { a, b: a, sig: null, fit: null, path: (walls && wallShape === 'free') || tab === 'dig' ? [a] : null } : null; if (drag) dragTo(e); }
    else if (drag) { drag = null; drawGhost(null); say('Shape put away. Lift your fingers and draw it again.'); }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) { if (e.pointerType === 'mouse') hoverAt(e); return; }
    if (drag && pts.size === 1) { dragTo(e); return; }
    const [ox, oy, btn] = pts.get(e.pointerId);
    const dx = e.clientX - ox, dy = e.clientY - oy;
    pts.set(e.pointerId, [e.clientX, e.clientY, btn]);
    moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) dist = Math.min(900, Math.max(12, dist * (pinch / d)));
      pinch = d;
      // two fingers turning round each other turn the view
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      if (twist != null) yaw += Math.atan2(Math.sin(ang - twist), Math.cos(ang - twist));
      twist = ang;
      pan(dx / 2, dy / 2);
    } else if (btn === 2 || e.shiftKey) pan(dx, dy);
    else { yaw -= dx * 0.006; pitch = Math.min(1.45, Math.max(0.35, pitch + dy * 0.005)); }
    place();
  });
  function pan(dx, dy) {
    const k = dist / 600;
    target.x -= (Math.cos(yaw) * dx + Math.sin(yaw) * dy) * k;
    target.z -= (-Math.sin(yaw) * dx + Math.cos(yaw) * dy) * k;
    // stay over your land and the map near it
    target.x = Math.min(x1 * PLOT + 1200, Math.max(x0 * PLOT - 1200, target.x));
    target.z = Math.min(z1 * PLOT + 1200, Math.max(z0 * PLOT - 1200, target.z));
  }
  const up = (e) => {
    const was = pts.get(e.pointerId);
    pts.delete(e.pointerId); pinch = 0; twist = null;
    if (drag) { if (e.type === 'pointerup') dropShape(); else { drag = null; drawGhost(null); } }
    else if (was && e.type === 'pointerup' && moved < 8 && was[2] === 0 && downAt && !drawing()) tapAt(e);
    downAt = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', (e) => { e.preventDefault(); dist = Math.min(900, Math.max(12, dist * (e.deltaY > 0 ? 1.12 : 0.89))); place(); }, { passive: false });

  root.addEventListener('click', (e) => {
    const t = (a) => e.target.closest(`[${a}]`)?.getAttribute(a);
    let v;
    if ((v = t('data-tab'))) { tab = v; hover = null; offer = null; walls = false; step = 'design'; drawGhost(null); say(v === 'ready' ? 'Pick a design, then its material and size, then tap your land to place it.' : v === 'pieces' ? 'Start with foundations on levelled land, then walls, then floors or a roof.' : v === 'dig' ? 'Choose a depth, then drag a line over your land where the trench goes.' : v === 'discover' ? 'Nobody starts out knowing how to make everything. Each discovery needs the ones before it, some building behind you, and materials for the experiment.' : ''); drawPanel(); return; }
    if ((v = t('data-section')) != null) { section[tab] = Number(v); walls = false; step = 'design'; offer = null; hover = null; drawGhost(null); cards.scrollLeft = 0; drawPanel(); return; }
    if ((v = t('data-walls'))) { walls = v === 'on'; wallStep = 'style'; offer = null; hover = null; drawGhost(null); drawPanel(); say(walls ? 'Pick the kind of wall first.' : 'Pick a design.'); return; }
    if ((v = t('data-wshape'))) { wallShape = v; drawPanel(); say(v === 'free' ? 'Press on your land and drag along where the wall goes, then let go.' : `${shapeName(v)}: press where its middle goes${v === 'square' ? ' (a corner, for a square)' : ''} and pull.`); return; }
    if ((v = t('data-wstyle'))) { wallStyle = v; wallMat = WALL_STYLES[v].mats[0]; wallStep = WALL_STYLES[v].mats.length > 1 ? 'material' : 'draw'; drawPanel(); say(wallStep === 'material' ? 'Now pick what it is built of.' : 'Pick a shape, or draw it by hand, then press on your land and pull.'); return; }
    if ((v = t('data-wmat'))) { wallMat = v; wallStep = 'draw'; drawPanel(); say('Pick a shape, or draw it by hand, then press on your land and pull.'); return; }
    if ((v = t('data-digedge'))) { digEdge = v; drawPanel(); say(DIG_EDGES[v].text); return; }
    if ((v = t('data-wstep'))) { wallStep = v; drag = null; drawGhost(null); drawPanel(); return; }
    // a ready building: the design, then its material, then its size, then where it goes
    if ((v = t('data-pick'))) {
      const b = BUILDINGS[v];
      choice = v; mat = matOrDef(v, mat); size = b.def; hover = null;
      step = designLocked(v) ? 'info' : b.mats.length > 1 ? 'material' : b.sizes.length > 1 ? 'size' : 'place';
      drawGhost(null); drawPanel(); say(step === 'info' ? `${b.name}: you can't build this yet.` : step === 'material' ? `${b.name}: what will it be built of?` : step === 'size' ? `${b.name}: how big?` : `${b.name}: tap your land to place it.`); return;
    }
    if ((v = t('data-mat'))) { mat = v; step = BUILDINGS[choice].sizes.length > 1 ? 'size' : 'place'; hover = null; drawPanel(); say(step === 'size' ? 'How big?' : 'Tap your land to place it.'); return; }
    if ((v = t('data-size')) != null) { size = Number(v); step = 'place'; hover = null; drawGhost(null); drawPanel(); say('Tap your land to place it. Turn it with R.'); return; }
    if ((v = t('data-step'))) { step = v; hover = null; drawGhost(null); drawPanel(); return; }
    if ((v = t('data-discover'))) {
      const r = opts.discover(v, builtPieces().length);
      say(r === 'ok' ? `You worked it out: ${DISCOVERIES[v].name}! What it lets you build is now open.` : WHY_NOT[r]);
      drawPanel(); return;
    }
    if ((v = t('data-shape'))) { shape = v; hover = null; drawGhost(null); drawPanel(); say(v === 'one' ? 'Tap to add one piece at a time. Drag to turn the view.' : `${SHAPES.find(([id]) => id === v)[2]}: press on your land and pull. ${v === 'line' || v === 'square' ? 'It runs from where you press to where you let go.' : 'It is centred where you press; one point sits where you let go.'} Two fingers (or right-drag) move the view, middle-drag turns it.`); return; }
    if ((v = t('data-piece'))) { piece = v; hover = null; if (v === 'foundation') { level = 0; drawGrid(); } drawPanel(); return; }
    switch (t('data-bv')) {
      case 'close': close(); break;
      case 'other': close(true); opts.onOther?.(plots, (gi + 1) % lands.length); break;
      case 'flatten': close(); opts.onFlatten(bumpy.map(({ ix, iz }) => ({ ix, iz }))); break;
      case 'walk': close(); opts.onWalk?.(); break;
      case 'bridge': close(); opts.onBridge?.(); break;
      case 'up': level = Math.min(MAX_LEVEL, level + 1); hover = null; drawGrid(); drawPanel(); break;
      case 'down': level = Math.max(0, level - 1); hover = null; drawGrid(); drawPanel(); break;
      case 'fill': fill = !fill; drawPanel(); break;
      case 'deeper': digDepth = Math.min(MAX_DEPTH, digDepth + 1); drawPanel(); break;
      case 'shallower': digDepth = Math.max(0, digDepth - 1); drawPanel(); break;
      case 'digwide': digWide = !digWide; drawPanel(); break;
      case 'dig': commit({ dig: offer.dig }, offer.dig.depth ? 'Dug!' : 'Filled in.').then(refreshGround); break;
      case 'turn': turn = (turn + 1) % 4; hover = null; drawGhost(null); break;
      case 'clear': plan = []; removing = new Set(); drawPlan(); drawBuilt(); drawPanel(); say('Plan cleared.'); break;
      case 'build': commit({ add: plan, remove: [...removing] }, 'Built!'); break;
      case 'cancel': offer = null; drawGhost(null); drawPanel(); break;
      case 'hire':
        if (offer.wall) commit({ wall: { ...offer.wall, how: 'hire' } }, `Builders took the job. Your wall will be ready in ${minutesFor(offer.fit.add.length)} minutes.`);
        else commit({ building: { ...offer, how: 'hire' } }, `A builder took the job. It will be ready in ${hireMinutes(offer.type, offer.s)} minutes.`);
        break;
      case 'self':
        if (offer.wall) commit({ wall: { ...offer.wall, how: 'self' } }, `Your ${wallName(offer.wall).toLowerCase()} is built!`);
        else commit({ building: { ...offer, how: 'self' } }, `Your ${BUILDINGS[offer.type].name} is built!`);
        break;
      default:
    }
  });
  // while building, keys belong to the Builder View (the world behind doesn't move)
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea')) return;
    e.stopImmediatePropagation();
    if (closeKey(e) || codesFor('builder').includes(e.code)) close();
    if (actionFor(e.code, { building: true }) === 'b_turn') { turn = (turn + 1) % 4; hover = null; drawGhost(null); }
  };
  window.addEventListener('keydown', onKey, true);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize(); place(); drawGrid(); drawBuilt(); drawPlan(); drawPanel();
  say(mine.some((p) => p.flat != null) ? 'Pick a design, then its material and size, then tap your land to place it. Drag to turn, scroll to zoom, right-drag to move.' : `Flatten a plot first (the Flatten land button, top right): buildings need a proper base.`);
  renderer.setAnimationLoop(() => { surround(); renderer.render(scene, camera); });

  function close(staying) {
    renderer.setAnimationLoop(null);
    for (const m of mapMeshes) { m.geometry.dispose(); m.material.dispose(); }
    renderer.dispose();
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', resize);
    host.innerHTML = '';
    if (!staying) opts.onClose?.();
  }
  return { close };
}

// Your plots in pieces of land that lie together (plots up to 3 apart count as one piece), the
// piece you stand on or nearest you (`near`: { x, z }) first, then the biggest
export function landGroups(mine, near) {
  const left = new Map(mine.map((p) => [`${p.ix},${p.iz}`, p]));
  const out = [];
  while (left.size) {
    const [k0, p0] = left.entries().next().value;
    left.delete(k0);
    const group = [p0], todo = [p0];
    while (todo.length) {
      const p = todo.pop();
      for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) {
        const k = `${p.ix + dx},${p.iz + dz}`, q = left.get(k);
        if (q) { left.delete(k); group.push(q); todo.push(q); }
      }
    }
    out.push(group);
  }
  const far = (g) => (near ? Math.min(...g.map((p) => Math.hypot((p.ix + 0.5) * PLOT - near.x, (p.iz + 0.5) * PLOT - near.z))) : 0);
  return out.map((g) => ({ g, d: far(g) })).sort((a, b) => a.d - b.d || b.g.length - a.g.length).map((o) => o.g);
}
