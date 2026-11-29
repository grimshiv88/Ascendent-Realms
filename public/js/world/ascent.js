// The Tower of Ascent (rules and numbers in data/ascent.mjs): the tower itself, built when you come
// near, and a climb through its endless floors.
//
// The tower is a round keep on a stone plinth whose tiers narrow as they rise, each ringed with
// glowing windows, up to a crown of light some 330 m over the plain, so it looks as if it never
// ends. All of it is one merged piece (a handful of draw calls). Inside the door is the Trial Hall:
// a round room 36 m across with a ring of pillars, the Climbing Stone by the door and the Stair of
// Light in the middle. Every floor of a climb is fought in that hall: rising to the next floor
// takes you up through the Stair of Light (a moment of light), and the hall comes back in the
// colours of the floor you reach, with that floor's foes in it.
import * as THREE from 'three';
import { stoneWallMat } from './city.js';
import { mergeStill } from './merge.js';
import { solidFloors } from './solidfloors.js';
import { maker } from './strongholds.js';
import { GlowLight } from './lightpool.js';
import { textTexture } from './spawn.js';
import { heightAt } from '../data/world-layout.mjs';
import { siteGround, lootCave } from '../data/sites.mjs';
import { chestLoot } from '../data/depths.mjs';
import { ITEMS } from '../data/items.mjs';
import { money } from '../data/money.mjs';
import {
  ASCENT_NAME, HALL_R, WALL_T, TOWER_R, HALL_H, DOOR, DOOR_H, STAIR_R, CHEST_EVERY, MIN_FLOOR_MS,
  ascentPlace, floorPlan, floorLevel, floorCoins, hallTint, checkpointOf, isKeeperFloor,
} from '../data/ascent.mjs';

const MATS = new Map();
const cached = (k, make) => { if (!MATS.has(k)) MATS.set(k, make()); return MATS.get(k); };
const plain = (color, r = 0.85, m = 0) => cached(`p${color}${r}${m}`, () => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m }));
const glowing = (color, k = 1.6) => cached(`g${color}${k}`, () => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.5 }));

// the tiers above the hall: [radius, top]; the crown of light sits on the last
const TIERS = [[TOWER_R, 64], [TOWER_R - 3, 124], [TOWER_R - 6, 178], [TOWER_R - 9, 226], [TOWER_R - 12, 266], [TOWER_R - 14.5, 298]];
const SPIRE_H = 34;
const PILLAR_R = 14.5; // the ring of pillars round the hall
const STONE_Z = HALL_R - 4; // the Climbing Stone, inside the door (local z; the door faces +z)
const START_Z = HALL_R - 7.5; // where you stand when a floor begins
const BUILD_AT = 1400, DROP_AT = 1800;

function buildAscent(at) {
  const ground = siteGround(at, TOWER_R + 6);
  const F = ground.top + 0.3;
  const cx = at.x, cz = at.z;
  const B = maker(cx, F, cz);
  const wallM = stoneWallMat('#8a8478'), wall2M = stoneWallMat('#726c62');
  const trimM = plain('#c8b48a', 0.6, 0.3), darkM = plain('#3a3630', 0.9), floorM = plain('#5e5a54', 0.7);
  const glowM = glowing('#ffd890', 1.5);

  // the plinth (down into the slope) and broad steps up to the door if the ground falls away
  const P = TOWER_R + 5, plinthLow = Math.min(-1.5, ground.low - F - 1.5);
  B.box(wall2M, 0, plinthLow, 0, 2 * P, -plinthLow, 2 * P);
  B.box(trimM, 0, -0.5, 0, 2 * P + 0.6, 0.5, 2 * P + 0.6);
  B.floor(-P, P, -P, P, 0, -plinthLow);
  let steps = 0;
  let outside = heightAt(cx, cz + P + 6) - F;
  if (outside < -0.3) {
    steps = Math.max(4, -outside * 1.8);
    outside = Math.min(-0.3, heightAt(cx, cz + P + steps) - F);
    B.stair(wall2M, 'z', -6, 6, P, P + steps, 0, outside, outside - 1.5);
    B.solidLine(-6.6, P, -6.6, P + steps, outside, 1.2 - outside, 0.6);
    B.solidLine(6.6, P, 6.6, P + steps, outside, 1.2 - outside, 0.6);
    for (const sx of [-1, 1]) B.box(wallM, sx * 6.6, outside - 1.5, P + steps / 2, 1.2, 2.7 - outside, steps);
  }

  // the hall's wall: a ring of stone blocks, with the tall door facing south (+z)
  const Rm = HALL_R + WALL_T / 2, N = 48, seg = (2 * Math.PI * Rm) / N + 0.15;
  const doorA = (DOOR + 0.6) / Rm;
  for (let i = 0; i < N; i++) {
    const a = ((i + 0.5) / N) * Math.PI * 2, gap = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < doorA;
    const y0 = gap ? DOOR_H : 0;
    const m = B.box(wallM, Math.sin(a) * Rm, y0, Math.cos(a) * Rm, seg, TIERS[0][1] - y0, WALL_T);
    m.rotation.y = a;
  }
  const ringSolids = (R, y, h, skipDoor) => {
    const n = Math.ceil((2 * Math.PI * R) / 2);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, gap = skipDoor && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < (DOOR + 1.3) / R;
      if (gap) B.solid(Math.sin(a) * R, Math.cos(a) * R, 1.3, DOOR_H, h - DOOR_H);
      else B.solid(Math.sin(a) * R, Math.cos(a) * R, 1.3, y, h);
    }
  };
  ringSolids(Rm, 0, TIERS[0][1], true);
  // the doorway: jambs, a lintel with the tower's name over it, and a brazier either side
  for (const sx of [-1, 1]) {
    B.box(wall2M, sx * (DOOR + 0.8), 0, TOWER_R + 0.3, 1.6, DOOR_H + 1, 1.4);
    B.solid(sx * (DOOR + 0.8), TOWER_R + 0.4, 1, 0, DOOR_H + 1);
    B.cyl(trimM, sx * (DOOR + 4), 0, TOWER_R + 2.2, 0.45, 2, 8, 0.75);
    B.cone(glowM, sx * (DOOR + 4), 2, TOWER_R + 2.2, 0.65, 1.4, 8);
    B.solid(sx * (DOOR + 4), TOWER_R + 2.2, 0.8, 0, 2.2);
  }
  B.box(trimM, 0, DOOR_H, TOWER_R + 0.3, 2 * DOOR + 4, 1.2, 1.6);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.7), new THREE.MeshBasicMaterial({ map: textTexture(ASCENT_NAME, { board: true }) }));
  sign.position.set(0, DOOR_H + 2.4, TOWER_R + 0.55);
  B.g.add(sign);
  B.light(0, 5, TOWER_R + 4, '#ffc870', 40, 26);

  // the tiers: each a little narrower, with a stone band at its foot, glowing windows round it and
  // battlements at its top; the spire and its crown of light on the last
  let y0 = TIERS[0][1];
  B.box(trimM, 0, HALL_H + 1.5, TOWER_R + 0.05, 6, 0.8, 0.4); // (a ledge over the door, to break the wall)
  TIERS.forEach(([r, top], k) => {
    const from = k === 0 ? DOOR_H + 2.5 : y0;
    if (k > 0) B.cyl(wallM, 0, y0, 0, r, top - y0, 28);
    B.cyl(trimM, 0, top - 1, 0, r + 0.7, 1.4, 28);
    if (k > 0) B.cyl(darkM, 0, y0, 0, r + 0.4, 1, 28);
    const wins = Math.max(6, Math.round(r * 0.6));
    for (let row = from + 4; row < top - 6; row += 14) {
      for (let i = 0; i < wins; i++) {
        const a = ((i + (row / 14) * 0.5) / wins) * Math.PI * 2;
        if (k === 0 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.4 && row < HALL_H + 6) continue;
        const w = B.box(glowM, Math.sin(a) * (r + 0.02), row, Math.cos(a) * (r + 0.02), 1.1, 4, 0.2);
        w.rotation.y = a;
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const m = B.box(wallM, Math.sin(a) * (r - 0.4), top + 0.4, Math.cos(a) * (r - 0.4), 1.8, 1.8, 1);
      m.rotation.y = a;
    }
    if (k > 0) ringSolids(r - 1, y0, top - y0 + 2.2, false);
    const h = r * 0.7;
    B.floor(-h, h, -h, h, top + 0.4, 1.4); // (a ledge to land on: the next tier stands on it)
    y0 = top;
  });
  const [rTop, yTop] = TIERS[TIERS.length - 1];
  B.cone(plain('#4a5a7a', 0.6, 0.3), 0, yTop + 0.4, 0, rTop - 0.6, SPIRE_H, 20);
  B.mesh(new THREE.OctahedronGeometry(3.2, 0), glowing('#ffe8a8', 2.4), 0, yTop + SPIRE_H + 6, 0).scale.set(1, 2, 1);
  B.solid(0, 0, rTop - 1.2, yTop, SPIRE_H);

  // the Trial Hall: a stone floor with rings set in it, a ceiling, and a ring of pillars
  B.cyl(floorM, 0, 0, 0, HALL_R + 0.5, 0.06, 40);
  for (const r of [STAIR_R + 0.6, 8, 12.5]) {
    const ring = B.mesh(new THREE.RingGeometry(r - 0.18, r, 48), trimM, 0, 0.08, 0);
    ring.rotation.x = -Math.PI / 2;
  }
  const ceil = B.mesh(new THREE.CircleGeometry(HALL_R + 0.5, 40), darkM, 0, HALL_H, 0);
  ceil.rotation.x = Math.PI / 2;
  // (the ceiling's slab: three pieces that cover the round hall without poking out of the tower)
  for (const [hx, hz] of [[HALL_R, HALL_R / 2], [HALL_R / 2, HALL_R], [HALL_R * 0.71, HALL_R * 0.71]]) B.floor(-hx, hx, -hz, hz, HALL_H + 1, 1);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2, x = Math.sin(a) * PILLAR_R, z = Math.cos(a) * PILLAR_R;
    B.cyl(wall2M, x, 0, z, 1, HALL_H, 12);
    B.cyl(trimM, x, 0, z, 1.4, 0.7, 12);
    B.cyl(trimM, x, HALL_H - 0.7, z, 1.4, 0.7, 12);
    B.box(glowM, x - Math.sin(a) * 1.02, 6, z - Math.cos(a) * 1.02, 0.3, 1.4, 0.3);
    B.solid(x, z, 1.1, 0, HALL_H);
  }
  // the Climbing Stone, inside the door
  const stone = B.box(darkM, 0, 0, STONE_Z, 1.4, 2.4, 0.6);
  stone.rotation.y = Math.PI;
  B.box(glowM, 0, 1.2, STONE_Z - 0.32, 0.5, 0.8, 0.06);
  B.solid(0, STONE_Z, 0.9, 0, 2.4);

  mergeStill(B.g, { cell: 80 });
  for (const l of B.lights) B.g.add(l);

  // what changes as you climb (not merged): the hall's light, the Stair of Light, and the seal of
  // light over the door while a climb is on
  const hallLight = new GlowLight('#ffb860', 60, 40, 1.5);
  hallLight.position.set(0, HALL_H - 2, 0);
  B.g.add(hallLight);
  const sigilMat = new THREE.MeshBasicMaterial({ color: '#ffb860', transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const sigil = new THREE.Mesh(new THREE.RingGeometry(STAIR_R - 0.5, STAIR_R, 40), sigilMat);
  sigil.rotation.x = -Math.PI / 2;
  sigil.position.set(0, 0.1, 0);
  B.g.add(sigil);
  const beamMat = new THREE.MeshBasicMaterial({ color: '#ffe8b0', transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(STAIR_R - 0.3, STAIR_R, HALL_H, 28, 1, true), beamMat);
  beam.position.set(0, HALL_H / 2, 0);
  beam.visible = false;
  B.g.add(beam);
  const sealMat = new THREE.MeshBasicMaterial({ color: '#ffd890', transparent: true, opacity: 0.4, side: THREE.DoubleSide, depthWrite: false });
  const seal = new THREE.Mesh(new THREE.PlaneGeometry(2 * DOOR, DOOR_H), sealMat);
  seal.position.set(0, DOOR_H / 2, HALL_R + 0.4);
  seal.visible = false;
  B.g.add(seal);
  const sealSolids = [];
  for (let x = -DOOR + 0.6; x <= DOOR - 0.6 + 0.01; x += 1.2) sealSolids.push({ x: cx + x, z: cz + HALL_R + 0.6, r: 0.8, kind: 'wall', built: true, y: F, height: DOOR_H });
  B.g.position.set(cx, F, cz);
  B.g.name = 'tower-of-ascent';

  const walk = solidFloors(cx, F, cz, P + steps + 2, B.floors, B.ramps);
  const toWorld = (x, z) => ({ x: cx + x, z: cz + z });
  return {
    group: B.g, solid: B.solids, floorAt: walk.floorAt, blockAt: walk.blockAt, ceilAt: walk.ceilAt, F, x: cx, z: cz,
    stone: toWorld(0, STONE_Z), start: toWorld(0, START_Z), door: toWorld(0, P + steps + 3),
    sealSolids,
    // where the foes wait: round the far (north) half of the hall
    spot(i, n) { const a = Math.PI + ((i + 0.5) / n - 0.5) * 2.2, d = 7 + (i % 3) * 2.2; return toWorld(Math.sin(a) * d, Math.cos(a) * d); },
    tint(color) { hallLight.color.set(color); sigilMat.color.set(color); },
    setStair(open) { beam.visible = open; sigilMat.opacity = open ? 0.8 : 0.35; },
    setSeal(on) { seal.visible = on; },
    pulse(t) { if (beam.visible) beamMat.opacity = 0.26 + Math.sin(t * 3) * 0.08; },
  };
}

// `ctx`: { scene, colliders, hud (the element the badge goes in), creatures(), game(),
//   say(text, kind), onEvent(type, data), place(x, z, heading) (stand you there) }
export function createAscent(ctx) {
  const at = ascentPlace();
  let built = null;
  let run = null; // { floor, foes: [], open, best, waitIn, checkAt, floorAt, moving (between floors) }
  let badge = null, fade = null, badgeText = '';
  const { say, onEvent } = ctx;

  function showBadge(text) {
    if (!badge) {
      badge = document.createElement('div');
      badge.id = 'ascent-badge';
      badge.setAttribute('aria-live', 'polite');
      ctx.hud.append(badge);
    }
    if (text === badgeText) return;
    badgeText = text;
    badge.textContent = text;
    badge.classList.toggle('hidden', !text);
  }
  // the moment of light between floors: the screen goes white, the work is done, it clears
  function flash(work) {
    if (!fade) {
      fade = document.createElement('div');
      fade.id = 'ascent-fade';
      document.body.append(fade);
    }
    fade.classList.add('on');
    setTimeout(() => { work(); requestAnimationFrame(() => fade.classList.remove('on')); }, 380);
  }
  const alive = () => run.foes.filter((m) => !(m.dead || m.hp <= 0)).length;
  function floorBadge() {
    if (!run) { showBadge(''); return; }
    const left = alive();
    showBadge(`${ASCENT_NAME} · Floor ${run.floor} · ${run.open ? 'The Stair of Light is open' : `${left} ${left === 1 ? 'foe' : 'foes'} left`}`);
  }
  function clearFoes() { ctx.creatures()?.removeWhere((m) => m.site === 'ascent'); if (run) run.foes = []; }

  // the foes of the floor you are on, in the hall's far half
  function fillFloor() {
    const creatures = ctx.creatures(), n = run.floor, plan = floorPlan(n);
    built.tint(hallTint(n));
    built.setStair(false);
    run.open = false;
    clearFoes();
    const extra = (more) => ({ keep: true, site: 'ascent', angry: true, y: built.F, title: `${ASCENT_NAME} · Floor ${n}`, ...more });
    const total = plan.foes.length + (plan.keeper ? 1 : 0);
    plan.foes.forEach(([kind, level], i) => {
      const p = built.spot(i, total);
      run.foes.push(creatures.spawnAt(kind, level + Math.round(Math.random() * 2 - 1), p.x, p.z, extra()));
    });
    if (plan.keeper) {
      const [kind, level] = plan.keeper, p = built.spot(total - 1, total);
      run.foes.push(creatures.spawnAt(kind, level, p.x, p.z, extra({ boss: true, title: `Keeper of Floor ${n}` })));
    }
    run.floorAt = performance.now();
    run.moving = false;
    say(plan.keeper ? `Floor ${n}: the Keeper of Floor ${n} waits for you!` : `Floor ${n}: ${plan.foes.length} foes, level ${plan.level}`, plan.keeper ? 'hurt' : 'area');
    floorBadge();
  }
  function cleared() {
    const game = ctx.game(), n = run.floor, first = n > run.best;
    run.open = true;
    built.setStair(true);
    const coins = floorCoins(n);
    game.gainCoins(coins);
    let line = `Floor ${n} cleared! +${money(coins)}. The Stair of Light is open: step into it to rise`;
    if (n % CHEST_EVERY === 0 && first) {
      const c = game.character;
      const loot = chestLoot(lootCave({ region: 'heart', kind: 'tower', level: floorLevel(n) }), c.cls, c.level);
      for (const [id, k] of loot.items) game.addItem(id, k);
      game.gainCoins(loot.coins);
      onEvent?.('chest', { coins: loot.coins, items: loot.items.map(([id, k]) => `${k > 1 ? `${k} ` : ''}${ITEMS[id].name}`) });
      line = `Floor ${n} cleared! A chest of the tower is yours: +${money(coins + loot.coins)}. Step into the Stair of Light to rise`;
    }
    if (first) { run.best = n; game.character.ascent = { best: n, at: Date.now() }; game.touch('ascent'); }
    if (isKeeperFloor(n)) line += `. Checkpoint! Your next climb may start on Floor ${checkpointOf(run.best) + 1}`;
    say(line, 'exp');
    onEvent?.('ascent-cleared', { floor: n, first });
    floorBadge();
  }
  function rise() {
    run.waitIn = 0;
    run.moving = true;
    flash(() => {
      if (!run || !built) return;
      run.floor++;
      ctx.place(built.start.x, built.start.z, Math.PI);
      fillFloor();
    });
  }
  // the end of a climb: `how` is 'left', 'fell' or 'gone' (you were taken away from the tower)
  function end(how) {
    if (!run) return;
    const reached = run.open ? run.floor : run.floor - 1;
    clearFoes();
    run = null;
    ctx.colliders.remove(built?.sealSolids || []);
    built?.setSeal(false);
    built?.setStair(false);
    built?.tint(hallTint(1));
    showBadge('');
    onEvent?.('ascent-end', { how, reached });
  }

  return {
    get built() { return built; },
    climbing: () => !!run,
    floor: () => run?.floor || 0,
    // build the tower when you come near, take it down when you are far
    update(x, z, dt, t) {
      if (!at) return;
      const d = Math.hypot(x - at.x, z - at.z);
      if (d < BUILD_AT && !built) { built = buildAscent(at); ctx.scene.add(built.group); ctx.colliders.add(built.solid); }
      else if (d > DROP_AT && built) { end('gone'); ctx.scene.remove(built.group); ctx.colliders.remove(built.solid); built = null; }
      if (!run || !built) return;
      built.pulse(t);
      // (taken out of the tower another way: a portal, the admin's teleport)
      if (d > HALL_R + 30) { end('gone'); return; }
      run.checkAt -= dt;
      if (run.moving) return;
      if (run.checkAt <= 0) {
        run.checkAt = 0.4;
        if (!run.open && alive() === 0 && performance.now() - run.floorAt > MIN_FLOOR_MS + 500) cleared();
        else floorBadge();
      }
      // standing in the open Stair of Light a moment takes you up
      if (run.open && Math.hypot(x - at.x, z - at.z) < STAIR_R - 0.3) { run.waitIn += dt; if (run.waitIn > 0.6) rise(); } else run.waitIn = 0;
    },
    // what the use key does here (see world.js useHere)
    useLabel(x, z) {
      if (!built || Math.hypot(x - built.stone.x, z - built.stone.z) > 2.6) return null;
      if (run) return ['Leave the tower (ends your climb)', () => { const p = built.door; end('left'); ctx.place(p.x, p.z, 0); say('You leave the Tower of Ascent. Your climb is over', 'note'); }];
      return ['Touch the Climbing Stone', () => onEvent?.('ascent')];
    },
    // begin a climb on floor `from` (main.js has asked the server it may); `best` is your best floor
    start(from, best) {
      if (!built || run) return false;
      run = { floor: from, foes: [], open: false, best, waitIn: 0, checkAt: 0.4, floorAt: 0, moving: true };
      ctx.colliders.add(built.sealSolids);
      built.setSeal(true);
      flash(() => { if (!run) return; ctx.place(built.start.x, built.start.z, Math.PI); fillFloor(); });
      return true;
    },
    // you fell in the tower: no life is lost, you are carried out to the door
    fell() {
      if (!run) return false;
      const game = ctx.game(), floor = run.floor;
      end('fell');
      game.heal(Math.ceil(game.stats().hp * 0.5));
      flash(() => ctx.place(built.door.x, built.door.z, 0));
      say(`You fall on Floor ${floor}, and the tower carries you out to its door. You lose no life, but your climb is over`, 'hurt');
      return true;
    },
    leave(how = 'left') { end(how); },
  };
}
