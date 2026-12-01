// Dragon eggs (see data/eggs.mjs): the nests at the dragons' and wyverns' lairs, taking an egg (the
// parent sees you and attacks), hatching it step by step, and the hatchling that follows you about
// until it is grown enough to fly you.
//   - a nest: a ring of scorched rocks round a bed of twigs, with up to 2 eggs (a taken egg is laid
//     again 30 minutes later)
//   - hatching: set the egg down (from the bag) somewhere that suits it (fire eggs by a lit campfire,
//     frost eggs on snow and ice, storm eggs high on a mountain). While you are near it warms; now
//     and then it rocks and must be turned (E beside it) before it warms any more. Fully warm, it
//     cracks open, and the hatchling is yours.
//   - the hatchling follows you (it flutters after you, and flies with you when you fly), puffs
//     little breaths, and grows; after 45 minutes with you it is a grown beast you can ride.
import { inTower } from '../data/ascent.mjs';
import { aAn } from '../data/words.mjs';
import * as THREE from 'three';
import { keyName, codeFor } from '../data/controls.mjs';
import { BEASTS, lairsNear } from '../data/beasts.mjs';
import { NEST_LOOK, STAR_EGG } from '../data/dragons.mjs';
import { EGGS, HEAT, NEST_EGGS, EGG_RETURNS, TURN_EVERY, GROW_SECS, EGG_NEAR } from '../data/eggs.mjs';
import { ITEMS } from '../data/items.mjs';
import { buildBeast, animateBeast, makeBreath } from './beasts.js';

// ---------- an egg ----------
// standing on its base at y = 0, `size` metres tall; the markings are its kind's (veins of light,
// speckles, or ice crystals)
// (Astrazhar's egg on the Star Throne: black, veined with purple light, in a faint purple glow)
const STAR = { size: STAR_EGG.size, look: { shell: STAR_EGG.shell, mark: STAR_EGG.mark, marks: 'veins', glow: 2.6, halo: STAR_EGG.glow } };
export function buildEgg(id) {
  const e = EGGS[id] || STAR, L = e.look;
  const g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  const pts = [];
  const R = (a) => Math.sin(a) * 0.36 * (1 + 0.14 * Math.cos(a)); // (fuller at the bottom)
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; pts.push(new THREE.Vector2(Math.max(0.0001, R(a)), 0.5 - Math.cos(a) * 0.5)); }
  const shellM = new THREE.MeshStandardMaterial({ color: L.shell, roughness: L.marks === 'crystals' ? 0.25 : 0.55, metalness: 0.05 });
  const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), shellM);
  shell.castShadow = true; body.add(shell);
  // a point on the shell: `u` round (radians), `v` from the bottom (0) to the top (1)
  const on = (u, v, out = 1) => { const a = Math.acos(1 - 2 * v); const r = R(a) * out; return new THREE.Vector3(Math.cos(u) * r, 0.5 - Math.cos(a) * 0.5, Math.sin(u) * r); };
  const markM = L.glow
    ? new THREE.MeshStandardMaterial({ color: L.mark, emissive: L.mark, emissiveIntensity: L.glow, roughness: 0.4, transparent: L.marks === 'crystals', opacity: 0.85 })
    : new THREE.MeshStandardMaterial({ color: L.mark, roughness: 0.7 });
  let seed = [...id].reduce((a, c) => a * 31 + c.charCodeAt(0), 7) % 9973;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (L.marks === 'veins') {
    // cracks of light wandering up the shell
    for (let k = 0; k < 7; k++) {
      let u = rnd() * Math.PI * 2, v = 0.08 + rnd() * 0.15;
      const path = [];
      for (let i = 0; i < 8; i++) { path.push(on(u, Math.min(0.95, v), 1.012)); u += (rnd() - 0.5) * 0.7; v += 0.08 + rnd() * 0.06; }
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 24, 0.009, 4), markM);
      body.add(tube);
    }
  } else if (L.marks === 'spots') {
    const spot = new THREE.SphereGeometry(1, 8, 6);
    for (let k = 0; k < 26; k++) {
      const p = on(rnd() * Math.PI * 2, 0.12 + rnd() * 0.8, 0.985);
      const m = new THREE.Mesh(spot, markM); m.position.copy(p); m.scale.setScalar(0.018 + rnd() * 0.03);
      body.add(m);
    }
  } else {
    // ice crystals growing out of the shell
    const cone = new THREE.ConeGeometry(0.025, 0.12, 5);
    for (let k = 0; k < 22; k++) {
      const p = on(rnd() * Math.PI * 2, 0.1 + rnd() * 0.85, 0.97);
      const m = new THREE.Mesh(cone, markM); m.position.copy(p);
      const n = new THREE.Vector3(p.x, p.y - 0.5, p.z).normalize();
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
      m.scale.setScalar(0.6 + rnd() * 0.9);
      body.add(m);
    }
  }
  if (L.halo) {
    const halo = new THREE.Mesh(shell.geometry, new THREE.MeshBasicMaterial({ color: L.halo, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide }));
    halo.scale.setScalar(1.14); halo.position.y = -0.035; body.add(halo);
  }
  g.scale.setScalar(e.size);
  // a gentle glow; a rock as it wants turning; a shudder as it hatches
  g.userData.tick = (t, { rock = 0, crack = 0 } = {}) => {
    if (L.glow && L.marks !== 'crystals') markM.emissiveIntensity = L.glow * (L.flicker ? (Math.sin(t * 23) > 0.6 ? 1.8 : 0.6) : 0.8 + Math.sin(t * 2) * 0.25);
    const wob = rock * Math.sin(t * 9) * 0.18 + crack * Math.sin(t * 31) * 0.12;
    body.rotation.z = wob; body.rotation.x = wob * 0.4;
  };
  return g;
}

// ---------- the nests: each built to suit its beast (data/dragons.mjs NEST_LOOK) ----------
//   basalt     (Fire Dragon): black basalt columns round a bed of ash, glowing cracks of magma in it
//   icespires  (Frost Dragon): tall spires of clear ice leaning out round a bed of packed snow
//   lodestone  (Storm Dragon): dark iron standing stones with blue veins that flicker, on iron sand
//   starthrone (Astrazhar): a black glass dais ringed with purple crystal, lights circling over it
//   scorched / snowring / stones (the wyverns): a nest of twigs on burnt rock, on snow, or on stones
// `slots` are where its eggs lie; `tick(t)` makes it glow and flicker.
const NEST_GEO = {
  rock: new THREE.DodecahedronGeometry(1, 0),
  column: new THREE.CylinderGeometry(1, 1, 1, 6),
  spire: new THREE.ConeGeometry(1, 1, 5),
  slab: new THREE.BoxGeometry(1, 1, 1),
  crystal: new THREE.OctahedronGeometry(1, 0),
  twig: new THREE.CylinderGeometry(1, 1, 1, 4),
  mote: new THREE.SphereGeometry(1, 6, 4),
};
export function buildNest(kind) {
  const look = NEST_LOOK[kind] || 'stones';
  const g = new THREE.Group();
  const big = kind.endsWith('dragon') || kind === 'dragon_king';
  const r = kind === 'dragon_king' ? 4.2 : big ? 2.4 : 1.6;
  let seed = [...kind].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 11) % 9973;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647); // (the same nest every time)
  const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
  const add = (geo, mat, x, y, z, sx, sy, sz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy ?? sx, sz ?? sx); m.castShadow = true; g.add(m); return m; };
  const glows = []; // [material, base intensity, flicker?]
  let motes = null;
  const bed = (color, h = 0.18, o = {}) => add(new THREE.CylinderGeometry(r * 0.95, r * 0.72, r * h, 24), M(color, o), 0, r * 0.04, 0, 1);
  const twigs = (color, n = 26) => {
    const tm = M(color, { roughness: 1 });
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, d = r * (0.6 + rnd() * 0.35);
      const m = add(NEST_GEO.twig, tm, Math.cos(a) * d, r * 0.16, Math.sin(a) * d, 0.03, r * 0.9, 0.03);
      m.rotation.set(Math.PI / 2, 0, a + 1.3 + rnd() * 0.5); m.castShadow = false;
    }
  };
  const ring = (n, fn) => { for (let i = 0; i < n; i++) fn((i / n) * Math.PI * 2 + rnd() * 0.15, i); };
  if (look === 'basalt') {
    const stone = M('#1a1514', { roughness: 0.8 });
    ring(14, (a, i) => { const h = r * (0.22 + rnd() * 0.35); const m = add(NEST_GEO.column, stone, Math.cos(a) * r, h / 2, Math.sin(a) * r, r * (0.16 + rnd() * 0.06), h, r * (0.16 + rnd() * 0.06)); m.rotation.y = i; });
    bed('#2a2422', 0.16);
    // cracks of magma through the ash, and embers
    const magma = M('#ff5a10', { emissive: '#ff4a08', emissiveIntensity: 1.6, roughness: 0.5 }); glows.push([magma, 1.6, false]);
    for (let i = 0; i < 7; i++) { const a = rnd() * Math.PI, m = add(NEST_GEO.slab, magma, (rnd() - 0.5) * r, r * 0.125, (rnd() - 0.5) * r, r * (0.5 + rnd() * 0.5), 0.02, 0.05); m.rotation.y = a; m.castShadow = false; }
  } else if (look === 'icespires') {
    const ice = M('#cfeaff', { roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.82, emissive: '#4aa8e0', emissiveIntensity: 0.15 });
    ring(12, (a) => { const h = r * (0.7 + rnd() * 0.9); const m = add(NEST_GEO.spire, ice, Math.cos(a) * r, h * 0.45, Math.sin(a) * r, r * 0.13, h, r * 0.13); m.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); });
    bed('#eef6fc', 0.2, { roughness: 0.6 });
  } else if (look === 'lodestone') {
    const iron = M('#2a3040', { roughness: 0.45, metalness: 0.7 });
    const vein = M('#9ae8ff', { emissive: '#7ad8ff', emissiveIntensity: 1.4 }); glows.push([vein, 1.4, true]);
    ring(7, (a) => {
      const h = r * (0.9 + rnd() * 0.5);
      const m = add(NEST_GEO.slab, iron, Math.cos(a) * r * 1.05, h / 2, Math.sin(a) * r * 1.05, r * 0.28, h, r * 0.16); m.rotation.y = -a;
      const v = add(NEST_GEO.slab, vein, 0, 0.1, 0.51, 0.08, 0.7, 0.02); m.add(v); v.castShadow = false; // (a vein up its inner face)
    });
    bed('#3a3a42', 0.16, { roughness: 0.7, metalness: 0.4 });
  } else if (look === 'starthrone') {
    // a black glass dais, two steps, ringed with purple crystal; lights circle slowly above
    const glass = M('#0c0814', { roughness: 0.12, metalness: 0.3 });
    add(new THREE.CylinderGeometry(r * 1.25, r * 1.4, r * 0.18, 8), glass, 0, r * 0.09, 0, 1);
    add(new THREE.CylinderGeometry(r * 0.85, r * 1.0, r * 0.16, 8), glass, 0, r * 0.26, 0, 1);
    const cry = M('#a040ff', { emissive: '#8a30ff', emissiveIntensity: 1.3, roughness: 0.2, transparent: true, opacity: 0.9 }); glows.push([cry, 1.3, false]);
    ring(10, (a) => { const h = r * (0.45 + rnd() * 0.55); const m = add(NEST_GEO.crystal, cry, Math.cos(a) * r * 1.2, r * 0.18 + h * 0.4, Math.sin(a) * r * 1.2, r * 0.09, h, r * 0.09); m.rotation.set(Math.sin(a) * 0.3, a, -Math.cos(a) * 0.3); });
    const moteM = new THREE.MeshBasicMaterial({ color: '#e0c0ff' });
    motes = new THREE.Group(); motes.position.y = r * 0.9; g.add(motes);
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(NEST_GEO.mote, moteM); const a = (i / 9) * Math.PI * 2; m.position.set(Math.cos(a) * r * 0.75, Math.sin(i * 1.7) * r * 0.15, Math.sin(a) * r * 0.75); m.scale.setScalar(0.05 + (i % 3) * 0.02); motes.add(m); }
    return { g, slots: [new THREE.Vector3(0, r * 0.34, 0)], r, tick: nestTick(glows, motes) };
  } else if (look === 'scorched') {
    const rock = M('#241a16');
    ring(16, (a, i) => { const m = add(NEST_GEO.rock, rock, Math.cos(a) * r, r * 0.08, Math.sin(a) * r, r * (0.2 + (i % 3) * 0.05)); m.rotation.set(i, i * 2, 0); });
    bed('#2e2018'); twigs('#1e140e');
    const ember = M('#ff7a1a', { emissive: '#ff5a10', emissiveIntensity: 1.2 }); glows.push([ember, 1.2, false]);
    for (let i = 0; i < 6; i++) { const a = rnd() * Math.PI * 2, d = r * (0.3 + rnd() * 0.5); add(NEST_GEO.mote, ember, Math.cos(a) * d, r * 0.14, Math.sin(a) * d, 0.04).castShadow = false; }
  } else if (look === 'snowring') {
    const snow = M('#f2f8fc', { roughness: 0.85 });
    ring(12, (a) => { add(NEST_GEO.mote, snow, Math.cos(a) * r, r * 0.04, Math.sin(a) * r, r * 0.3, r * 0.16, r * 0.3).castShadow = false; });
    bed('#dce8f0'); twigs('#8a8478');
  } else {
    const rock = M('#5a564e');
    ring(16, (a, i) => { const m = add(NEST_GEO.rock, rock, Math.cos(a) * r, r * 0.08, Math.sin(a) * r, r * (0.2 + (i % 3) * 0.05)); m.rotation.set(i, i * 2, 0); });
    bed('#3a2a1c'); twigs('#4a3220');
  }
  const slots = [new THREE.Vector3(-r * 0.25, r * 0.12, 0), new THREE.Vector3(r * 0.28, r * 0.12, r * 0.12), new THREE.Vector3(0, r * 0.12, -r * 0.3)];
  return { g, slots, r, tick: nestTick(glows, motes) };
}
// (glows breathe or flicker like sparks; the star lights circle)
const nestTick = (glows, motes) => (t) => {
  for (const [m, base, flick] of glows) m.emissiveIntensity = base * (flick ? (Math.sin(t * 19 + base) > 0.7 ? 1.6 : 0.55) : 0.75 + Math.sin(t * 1.6) * 0.25);
  if (motes) motes.rotation.y = t * 0.25;
};

export function createHatchery({ scene, game, say, onEvent, getPos, getPlayer, groundAt, landAt, fireNear, angerParent, canPlace, onGrown }) {
  const c = () => game.character;
  const nests = new Map(); // lair id -> { L, kind, x, z, y, group, eggs: [{ mesh, slot }] }
  const placed = new Map(); // a placed egg (its record in the character) -> its mesh
  let scanT = 0, saveT = 0, sayT = -99;

  // ---------- the nests at the lairs ----------
  // (for the Fire Dragons, on the crater's rim, away from the lava)
  function nestSpot(L) {
    // (the Star Throne's dais stands beside where Astrazhar rests)
    if (L.kind === 'dragon_king') return { x: L.x + 22, z: L.z + 8 };
    if (L.kind !== 'fire_dragon') return { x: L.x, z: L.z };
    let best = null;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (const d of [215, 240, 270]) { const x = L.x + Math.cos(a) * d, z = L.z + Math.sin(a) * d; const h = landAt(x, z); if (!best || h > best.h) best = { x, z, h }; }
    }
    return best;
  }
  const taken = (id) => ((c().nests ||= {})[id] ||= []).filter((at) => Date.now() - at < EGG_RETURNS);
  function scanNests(p) {
    for (const [id, n] of nests) if (Math.hypot(n.x - p.x, n.z - p.z) > 650) { scene.remove(n.group); nests.delete(id); }
    for (const L of lairsNear(p.x, p.z, 520)) {
      const bound = L.kind === 'dragon_king'; // (Astrazhar's own egg: it is never taken)
      if ((!EGGS[L.kind] && !bound) || nests.has(L.id)) continue;
      const at = nestSpot(L), y = landAt(at.x, at.z);
      const { g, slots, tick, r } = buildNest(L.kind);
      g.position.set(at.x, y, at.z);
      scene.add(g);
      nests.set(L.id, { L, kind: L.kind, x: at.x, z: at.z, y, group: g, slots, tick, bound, reach: Math.max(3.5, r + 1.4), eggs: [] });
    }
    for (const n of nests.values()) {
      // as many eggs as the nest has now
      const want = n.bound ? 1 : Math.max(0, NEST_EGGS - taken(n.L.id).length);
      while (n.eggs.length > want) n.group.remove(n.eggs.pop());
      while (n.eggs.length < want) { const m = buildEgg(n.kind); m.position.copy(n.slots[n.eggs.length]); m.rotation.y = n.eggs.length * 2.1; n.group.add(m); n.eggs.push(m); }
    }
  }
  const nestNear = (x, z, r) => [...nests.values()].find((n) => n.eggs.length && Math.hypot(n.x - x, n.z - z) < (r ?? n.reach)) || null;
  function takeEgg(n) {
    if (n.bound) { say(`Astrazhar's egg lies on the Star Throne, black as the night sky and glowing purple. It is bound to the throne: no one can take it`, 'note'); return; }
    if (game.addItem(`egg_${n.kind}`, 1) === false) { say('Your bag is full', 'hurt'); return; }
    taken(n.L.id);
    c().nests[n.L.id] = [...taken(n.L.id), Date.now()];
    game.touch('bag');
    scanNests(getPos());
    // if its parent is about, it sees you: from now on it hunts you down whenever it sees you
    const parent = angerParent(n.L.id);
    if (parent) { (c().grudges ||= {})[n.L.id] = true; game.touch('bag'); }
    const back = Math.round(EGG_RETURNS / 3600e3);
    say(parent ? `You take ${aAn(EGGS[n.kind].beast)} Egg… the ${parent.kind.name} sees you! It screams and dives at you. It will never forget you now` : `You take ${aAn(EGGS[n.kind].beast)} Egg from the nest. Set it down somewhere that suits it to hatch it (from your bag). It will be ${back} hours or so before the ${EGGS[n.kind].beast.toLowerCase()} lays another`, parent ? 'hurt' : 'exp');
    onEvent?.('egg-taken', { kind: n.kind });
  }

  // ---------- eggs set down to hatch ----------
  const eggs = () => (c().eggs ||= []);
  function heatOk(e) {
    const need = EGGS[e.kind].heat;
    if (need === 'fire') return !!fireNear(e.x, e.z, 4);
    const s = landAt(e.x, e.z, true);
    if (need === 'cold') return s.region === 'frost' || s.h > 1300;
    return s.h > 1200; // (storm)
  }
  function placeEgg(itemId) {
    const id = ITEMS[itemId]?.egg;
    if (!id || !game.has(itemId)) return false;
    const why = canPlace();
    if (why) { say(why, 'note'); return false; }
    const p = getPos(), h = getPlayer().heading;
    const x = p.x + Math.sin(h) * 1.4, z = p.z + Math.cos(h) * 1.4;
    game.removeItem(itemId, 1);
    const e = { kind: id, x, z, warm: 0, sinceTurn: 0, needTurn: false, crack: 0 };
    eggs().push(e);
    game.touch('bag');
    say(`You set the ${EGGS[id].beast} Egg down. To hatch it needs ${HEAT[EGGS[id].heat]}, and you nearby. Turn it when it rocks ({key:use_animal} beside it)${heatOk(e) ? '. It is warming!' : '. It is not warming here yet.'}`, 'note');
    return true;
  }
  const eggNear = (x, z, r = 2.5) => eggs().find((e) => Math.hypot(e.x - x, e.z - z) < r) || null;
  let lastLook = null;
  function tendEgg(e) {
    const E = EGGS[e.kind], pct = Math.floor((e.warm / E.secs) * 100);
    if (e.needTurn) { e.needTurn = false; e.sinceTurn = 0; game.touch('bag'); say(`You turn the ${E.beast} Egg gently. ${pct}% warm`, 'exp'); return; }
    // pressed twice in a row: pick it back up (it cools down and must start again)
    if (lastLook?.e === e && performance.now() - lastLook.at < 3000) {
      if (game.addItem(`egg_${e.kind}`, 1) === false) { say('Your bag is full', 'hurt'); return; }
      eggs().splice(eggs().indexOf(e), 1); game.touch('bag');
      say(`You pick the ${E.beast} Egg back up. It cools down: it will have to warm from the start`, 'note');
      lastLook = null; return;
    }
    lastLook = { e, at: performance.now() };
    say(`${E.beast} Egg: ${pct}% warm. Needs ${HEAT[E.heat]}: ${heatOk(e) ? 'yes ✔' : 'not here ✘'}. ({key:use_animal} again to pick it up)`, 'note');
  }
  function hatch(e) {
    eggs().splice(eggs().indexOf(e), 1);
    const item = `hatchling_${e.kind}`;
    game.addItem(item, 1);
    c().petGrow ||= {}; c().petGrow[e.kind] = c().petGrow[e.kind] || 0;
    game.touch('bag');
    say(`The egg cracks open… a small ${EGGS[e.kind].beast.toLowerCase()} pushes out of the shell, its eyes light, and it looks up at you! It will follow you everywhere`, 'exp');
    onEvent?.('hatched', { kind: e.kind });
    makePet(item, e.x, e.z);
  }
  function tickEggs(dt, t, p) {
    for (const e of [...eggs()]) {
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      let m = placed.get(e);
      if (d < 300 && !m) { m = buildEgg(e.kind); m.position.set(e.x, landAt(e.x, e.z), e.z); scene.add(m); placed.set(e, m); }
      if (d >= 300 && m) { scene.remove(m); placed.delete(e); m = null; }
      if (!m) continue;
      const E = EGGS[e.kind];
      if (e.warm >= E.secs) {
        // fully warm: it shudders and cracks
        e.crack += dt;
        if (e.crack > 5) { scene.remove(m); placed.delete(e); hatch(e); continue; }
      } else if (d < EGG_NEAR && !e.needTurn && heatOk(e)) {
        e.warm = Math.min(E.secs, e.warm + dt);
        e.sinceTurn += dt;
        if (e.warm >= E.secs) say(`The ${E.beast} Egg is cracking! It is about to hatch`, 'exp');
        else if (e.sinceTurn > TURN_EVERY) { e.needTurn = true; if (d < 60) say(`The ${E.beast} Egg rocks: turn it ({key:use_animal} beside it), or it won't warm any more`, 'note'); }
      } else if (d < 12 && !e.needTurn && !heatOk(e) && t - sayT > 45) { sayT = t; say(`The ${E.beast} Egg is cold. It needs ${HEAT[E.heat]}`, 'note'); }
      m.userData.tick(t, { rock: e.needTurn ? 1 : 0, crack: e.warm >= E.secs ? 1 : 0 });
    }
  }

  // ---------- the hatchling that follows you ----------
  let pet = null; // { item, kind, root, x, z, air, heading, scale, puffT, breath }
  const petItem = () => Object.keys(EGGS).map((k) => `hatchling_${k}`).find((id) => game.has(id)) || null;
  function makePet(item, x, z) {
    if (pet) clearPet();
    const kind = ITEMS[item].hatchling, def = BEASTS[kind];
    const root = buildBeast(def);
    const base = (kind.endsWith('dragon') ? 2.2 : 1.5) / def.len;
    root.position.set(x, landAt(x, z), z);
    scene.add(root);
    pet = { item, kind, root, x, z, air: 0, heading: 0, base, puffT: 8 + Math.random() * 10, breath: null };
    sizePet();
  }
  function sizePet() {
    const k = Math.min(1, ((c().petGrow || {})[pet.kind] || 0) / GROW_SECS);
    pet.root.scale.setScalar(pet.base * (1 + k * 0.8)); // (it grows as it spends time with you)
  }
  function clearPet() {
    if (!pet) return;
    if (pet.breath) { scene.remove(pet.breath); pet.breath.userData.dispose(); }
    scene.remove(pet.root); pet = null;
  }
  function tickPet(dt, t, p) {
    const item = petItem();
    if (!item) { clearPet(); return; }
    if (!pet || pet.item !== item) { const h = getPlayer().heading; makePet(item, p.x - Math.sin(h) * 3, p.z - Math.cos(h) * 3); }
    const P = getPlayer();
    let dx = p.x - pet.x, dz = p.z - pet.z, d = Math.hypot(dx, dz);
    if (d > 160) { pet.x = p.x - Math.sin(P.heading) * 4; pet.z = p.z - Math.cos(P.heading) * 4; dx = p.x - pet.x; dz = p.z - pet.z; d = Math.hypot(dx, dz); }
    const ground = landAt(pet.x, pet.z);
    // it keeps close: it walks after you, and flutters to catch up (or to fly beside you)
    const pAir = P.flying ? Math.max(0, p.y - ground) : 0;
    let speed = 0;
    if (d > 3) { speed = Math.min(P.flying || d > 20 ? 70 : 9, (d - 2.5) * 1.6); pet.heading = Math.atan2(dx, dz); }
    else if (d > 0.5) pet.heading += Math.atan2(Math.sin(Math.atan2(dx, dz) - pet.heading), Math.cos(Math.atan2(dx, dz) - pet.heading)) * Math.min(1, dt * 2);
    const nx = pet.x + Math.sin(pet.heading) * speed * dt, nz = pet.z + Math.cos(pet.heading) * speed * dt;
    if (inTower(nx, nz)) speed = 0; // (no animal may enter the Tower of Ascent: it waits at the door)
    else { pet.x = nx; pet.z = nz; }
    const wantAir = P.flying ? pAir + 2 : d > 20 ? 2.5 : 0;
    pet.air += (wantAir - pet.air) * Math.min(1, dt * 3);
    pet.root.position.set(pet.x, landAt(pet.x, pet.z) + pet.air, pet.z);
    pet.root.rotation.y = pet.heading;
    // now and then a little puff of breath (fire, frost or sparks), just for show
    pet.puffT -= dt;
    if (pet.puffT <= 0 && !pet.breath && BEASTS[pet.kind].breath) {
      pet.puffT = 15 + Math.random() * 20;
      pet.breath = makeBreath(BEASTS[pet.kind].breath, 1.4, 0.25); pet.breathT = 0.9; scene.add(pet.breath);
    }
    if (pet.breath) {
      pet.breathT -= dt;
      pet.root.updateMatrixWorld(true);
      pet.root.userData.beast.mouth.getWorldPosition(pet.breath.position);
      pet.breath.rotation.set(0, pet.heading, 0);
      pet.breath.userData.tick(t);
      if (pet.breathT <= 0) { scene.remove(pet.breath); pet.breath.userData.dispose(); pet.breath = null; }
    }
    animateBeast(pet.root, t, { air: pet.air, speed: speed * 0.5, open: !!pet.breath });
    // growing up
    const g = (c().petGrow ||= {});
    g[pet.kind] = (g[pet.kind] || 0) + dt;
    if (Math.floor(g[pet.kind] / 10) !== Math.floor((g[pet.kind] - dt) / 10)) { sizePet(); game.touch('bag'); }
    if (g[pet.kind] >= GROW_SECS) {
      const kind = pet.kind, x = pet.x, z = pet.z, h = pet.heading;
      game.removeItem(pet.item, 1);
      delete g[kind];
      clearPet();
      game.addItem(`tamed_${kind}`, 1);
      game.touch('bag');
      onGrown?.(`tamed_${kind}`, x, z, h);
      say(`Your ${BEASTS[kind].name.toLowerCase()} is grown! It is big enough to fly you now: press ${keyName(codeFor('mount'))} beside it to climb on`, 'exp');
    }
  }

  function tick(dt, t) {
    const p = getPos();
    scanT -= dt;
    if (scanT <= 0) { scanT = 2; scanNests(p); }
    for (const n of nests.values()) { n.tick(t); for (const m of n.eggs) m.userData.tick(t); }
    tickEggs(dt, t, p);
    tickPet(dt, t, p);
    saveT -= dt;
    if (saveT <= 0) { saveT = 10; if (eggs().length) game.touch('bag'); }
  }

  // E: take an egg from a nest, or turn (look at, pick up) one you set down
  function interact() {
    const p = getPos();
    const e = eggNear(p.x, p.z);
    if (e) { tendEgg(e); return true; }
    const n = nestNear(p.x, p.z);
    if (n) { takeEgg(n); return true; }
    // an empty nest: the beast has not laid again yet
    const empty = [...nests.values()].find((q) => !q.eggs.length && Math.hypot(q.x - p.x, q.z - p.z) < 3.5);
    if (empty) {
      const next = Math.min(...taken(empty.L.id)) + EGG_RETURNS - Date.now();
      const mins = Math.max(1, Math.round(next / 60e3));
      say(`The nest is empty. The ${EGGS[empty.kind].beast.toLowerCase()} will lay another egg in ${mins >= 90 ? `about ${Math.round(mins / 60)} hours` : `${mins} minutes`}`, 'note');
      return true;
    }
    return false;
  }
  // what E would do here, for the use key's prompt (world.js useHere)
  function useLabel() {
    const p = getPos();
    if (eggNear(p.x, p.z)) return 'Your egg';
    const n = nestNear(p.x, p.z);
    if (n) return n.bound ? "Astrazhar's egg" : 'Take an egg';
    return [...nests.values()].some((q) => !q.eggs.length && Math.hypot(q.x - p.x, q.z - p.z) < 3.5) ? 'Empty nest' : null;
  }
  function tapTargets(list) {
    const p = getPos();
    for (const e of eggs()) if (Math.hypot(e.x - p.x, e.z - p.z) < 14) list.push([e.x, landAt(e.x, e.z) + 0.4, e.z, 1.2, () => (Math.hypot(e.x - getPos().x, e.z - getPos().z) < 2.5 ? tendEgg(e) : say('Walk up to the egg', 'note'))]);
    for (const n of nests.values()) if (n.eggs.length && Math.hypot(n.x - p.x, n.z - p.z) < 20) list.push([n.x, n.y + 0.6, n.z, 2.4, () => (Math.hypot(n.x - getPos().x, n.z - getPos().z) < n.reach ? takeEgg(n) : say('Walk up to the nest', 'note'))]);
  }

  return {
    tick, interact, useLabel, tapTargets, placeEgg,
    // where your hatchling is (for other players to see it)
    petSpot: () => (pet ? { kind: pet.kind, x: pet.x, y: pet.root.position.y, z: pet.z, heading: pet.heading, air: pet.air, scale: pet.root.scale.x } : null),
    clear() { for (const n of nests.values()) scene.remove(n.group); nests.clear(); for (const m of placed.values()) scene.remove(m); placed.clear(); clearPet(); },
    // (tests)
    debug: () => ({ nests: [...nests.values()].map((n) => ({ id: n.L.id, kind: n.kind, x: Math.round(n.x), z: Math.round(n.z), y: Math.round(n.y), eggs: n.eggs.length })), eggs: eggs().map((e) => ({ ...e, heat: heatOk(e) })), pet: pet ? { kind: pet.kind, x: Math.round(pet.x), z: Math.round(pet.z), air: Math.round(pet.air), grow: Math.round(c().petGrow?.[pet.kind] || 0) } : null }),
    debugWarm(secs) { for (const e of eggs()) { e.warm = Math.min(EGGS[e.kind].secs, e.warm + secs); e.needTurn = false; } },
    debugGrow(secs) { const g = (c().petGrow ||= {}); if (pet) g[pet.kind] = (g[pet.kind] || 0) + secs; },
    nestNear: (x, z, r) => nestNear(x, z, r),
  };
}
