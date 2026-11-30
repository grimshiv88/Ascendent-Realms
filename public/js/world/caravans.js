// Merchant caravans on the roads (rules and timetable in data/caravans.mjs), as each player's game
// shows them:
//   - within SEE_R of you: the wagon with its two draught animals, the merchant on the box and the
//     Guild guards walking beside it, where the timetable says it is (the same for everyone)
//   - an ambush on its road, when you are there to see it: monsters leap out and go for the wagon
//     and its guards; the wagon stops until they are beaten (you can help), and is lost if they
//     break it. Where nobody watches, the trip's own dice decide (data/caravans.mjs ambushOf).
//   - a lost caravan: its wagon lies tipped over at the spot, goods spilled, until its trip is over
//   - escort work taken at the Guild: a pillar of light shows where to find the wagon, and the
//     merchant pays you at the far end if you stayed with it (see tickEscort)
// Kept light: caravans are looked for twice a second, at most a few are near at once, the wagons
// share their shapes and materials, and the people are built only when close (crowd.js).
import * as THREE from 'three';
import { buildCharacter, animateCharacter } from '../characters/model.js';
import { lazyCharacter, isShown } from '../characters/crowd.js';
import { wearGear } from '../characters/gear.js';
import { joinParts } from './merge.js';
import { buildAnimal, animateAnimal } from './animalbody.js';
import { createMarkBeams } from './markbeams.js';
import { GOBLIN_LINE, monsterHit } from './creatures.js';
import { ANIMALS } from '../data/animals.mjs';
import { ITEMS } from '../data/items.mjs';
import { surfaceAt } from '../data/world-layout.mjs';
import { stageForLevel } from '../data/wilds.mjs';
import { guardHit } from '../data/hire.mjs';
import { now as serverNow } from '../data/clock.mjs';
import {
  SEE_R, SPEED, WAGON_HP, ESCORT_R, ESCORT_SHARE, JOIN_LATE_MS, UNSEEN_FIGHT_MS,
  caravansNear, legByKey, merchantOf, guardsOf, ambushOf, cargoOf, pointOn, stopById, stopName,
} from '../data/caravans.mjs';
import { moneyWords } from '../data/money.mjs';

const LOOK_EVERY = 0.5;    // seconds between looks for caravans near you
const TRADE_R = 5;         // how close to the wagon you trade with its merchant
const FIGHT_R = 30;        // the guards go for monsters this close to the wagon
const AMBUSHERS = {
  heart: ['goblin', 'goblin', 'hobgoblin'], warrens: ['hobgoblin', 'goblin'], peaks: ['drake'], fae: ['wisp'],
  mire: ['lizard', 'serpent'], frost: ['frostslime'], sun: ['sandlizard'],
};
const GUARD_GEAR = {
  novice: { weapon: 'iron_sword', body: 'leather_armor', head: 'leather_cap' },
  veteran: { weapon: 'steel_sword', body: 'chainmail', head: 'iron_helm' },
  elite: { weapon: 'steel_sword', body: 'knight_plate', head: 'knight_helm' },
};

// ---------- the wagon: one set of shapes and materials for every caravan ----------
let WAGON = null;
function wagonParts() {
  if (WAGON) return WAGON;
  const M = (geo, x, y, z, rx = 0, ry = 0, rz = 0) => ({ geo, at: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)) });
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  // the wooden bed, sides, box seat and the shafts to the animals (wagon faces +z)
  const wood = joinParts([
    M(box(1.9, 0.12, 3.6), 0, 0.95, 0), M(box(0.08, 0.45, 3.6), 0.91, 1.22, 0), M(box(0.08, 0.45, 3.6), -0.91, 1.22, 0),
    M(box(1.9, 0.45, 0.08), 0, 1.22, -1.76), M(box(1.6, 0.1, 0.5), 0, 1.55, 1.55), M(box(0.12, 0.6, 0.1), 0.7, 1.25, 1.75), M(box(0.12, 0.6, 0.1), -0.7, 1.25, 1.75),
    M(box(0.1, 0.1, 2.6), 0.45, 0.85, 2.9), M(box(0.1, 0.1, 2.6), -0.45, 0.85, 2.9), M(box(2.1, 0.12, 0.12), 0, 0.62, 1.1), M(box(2.1, 0.12, 0.12), 0, 0.62, -1.1), // (the axles)
  ]);
  // the canvas cover over hoops
  const cover = joinParts([M(new THREE.CylinderGeometry(0.98, 0.98, 2.7, 14, 1, true, -Math.PI / 2, Math.PI), 0, 1.3, -0.35, -Math.PI / 2)]);
  const crates = joinParts([M(box(0.55, 0.45, 0.55), 0.45, 1.24, 1.0), M(box(0.5, 0.4, 0.5), -0.4, 1.22, 1.05), M(box(0.45, 0.35, 0.45), 0.1, 1.6, 1.0)]);
  const sacks = joinParts([M(new THREE.SphereGeometry(0.28, 8, 6), -0.5, 1.12, -2.3), M(new THREE.SphereGeometry(0.25, 8, 6), 0.3, 1.1, -2.6), M(new THREE.SphereGeometry(0.3, 8, 6), 0.7, 1.15, -2.0)]);
  const wheel = new THREE.CylinderGeometry(0.62, 0.62, 0.14, 14);
  wheel.rotateZ(Math.PI / 2);
  const mat = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  WAGON = { wood, cover, crates, sacks, wheel, woodM: mat('#7a5634'), coverM: mat('#e8dcc0', 1), crateM: mat('#9a7448'), sackM: mat('#c9b48a', 1), wheelM: mat('#4a3420') };
  WAGON.coverM.side = THREE.DoubleSide;
  return WAGON;
}
function buildWagon() {
  const W = wagonParts();
  const g = new THREE.Group();
  const body = new THREE.Group(); // (tilted over when the wagon is lost)
  g.add(body);
  const add = (geo, mat, to = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; to.add(m); return m; };
  add(W.wood, W.woodM); const cover = add(W.cover, W.coverM); add(W.crates, W.crateM);
  const sacks = add(W.sacks, W.sackM, g); sacks.visible = false; // (spilled on the road when it is lost)
  const wheels = [[0.98, 1.1], [-0.98, 1.1], [0.98, -1.1], [-0.98, -1.1]].map(([x, z]) => { const w = add(W.wheel, W.wheelM); w.position.set(x, 0.62, z); return w; });
  return { g, body, cover, sacks, wheels };
}

// `creatures`, `getPos()`, `inWorld()`, `say(text, kind)`, `game()`, `onBlow(m, dmg)` (a guard's
// blow on a monster)
export function createCaravans({ scene, creatures, getPos, inWorld, say, game, onBlow }) {
  const views = new Map();   // leg key -> what is drawn of it
  const fates = new Map();   // leg key -> { lost, delay (ms the wagon stood still), fought, at } as this game saw it
  const beams = createMarkBeams(scene, () => !inWorld(), getPos);
  let lookT = 0, escortT = 0, beamKey = '';

  // ---------- where a caravan is, after any ambush on its road ----------
  // A fight you saw is played out here; one nobody saw is the trip's own dice: the wagon stands
  // UNSEEN_FIGHT_MS where it was set upon, then goes on (held) or lies there wrecked (lost).
  function fateOf(L, t) {
    const f = fates.get(L.key);
    if (f) return f;
    const a = ambushOf(L);
    if (!a || t < L.depart + a.ms) return { lost: false, delay: 0, fighting: false };
    if (!a.held) return { lost: true, delay: 0, at: a.at };
    return { lost: false, delay: Math.min(UNSEEN_FIGHT_MS, t - L.depart - a.ms) };
  }
  // the leg as it stands for you: its place on the road, held back by its fight
  function where(L, t) {
    const f = fateOf(L, t);
    if (f.lost) { const p = pointOn(L.route, L.route.len * (L.from === L.route.a ? f.at : 1 - f.at)); return { ...L, ...p, lost: true, onRoad: false, fighting: false }; }
    const tt = t - f.delay - (f.fighting ? t - f.since : 0); // (it stands still while it is fought over)
    const d = Math.max(0, Math.min(L.route.len, ((tt - L.depart) / 1000) * SPEED));
    const forward = L.from === L.route.a;
    const p = pointOn(L.route, forward ? d : L.route.len - d);
    return { ...L, x: p.x, z: p.z, heading: forward ? p.heading : p.heading + Math.PI, d, onRoad: tt < L.arrive, moving: tt >= L.depart && tt < L.arrive && !f.fighting, lost: false, fighting: !!f.fighting, delay: f.delay };
  }

  // ---------- building and dropping what you see ----------
  function makeView(L) {
    const M = merchantOf(L.route, L.k), G = guardsOf(L.route);
    const w = buildWagon();
    scene.add(w.g);
    const beast = ANIMALS[L.route.region === 'sun' ? 'camel' : 'horse'];
    const animals = [-0.55, 0.55].map((x) => { const a = buildAnimal(beast); a.userData.off = x; scene.add(a); return a; });
    // the merchant on the box seat, legs over the front
    const merchant = lazyCharacter(() => {
      const b = buildCharacter({ race: M.race, form: 'humanoid', look: {} });
      const legs = b.userData.rig?.legs || [];
      for (const l of legs) { l.hip.rotation.x = -Math.PI / 2; if (l.knee) l.knee.rotation.x = Math.PI / 2; }
      b.position.y = -((legs[0]?.thighLen ?? 0.45) + (legs[0]?.shinLen ?? 0.45)) + 0.05;
      return b;
    }, 1.2);
    merchant.position.set(0, 1.6, 1.4);
    w.body.add(merchant);
    // the Guild's hunters walking beside it, each with a place round the wagon
    const guards = [];
    for (let i = 0; i < G.n; i++) {
      const race = M.folk[(i + L.n) % M.folk.length];
      const body = lazyCharacter(() => { const b = buildCharacter({ race, form: 'humanoid' }); wearGear(b, Object.fromEntries(Object.entries(GUARD_GEAR[G.tier]).map(([k, id]) => [k, ITEMS[id]]))); return b; }, 1.8);
      scene.add(body);
      const side = i % 2 ? 1 : -1, row = Math.floor(i / 2);
      guards.push({ body, slot: { x: side * 1.9, z: 1.2 - row * 2.6 }, x: L.x, z: L.z, heading: L.heading, hp: 200 + G.level * 20, swing: 0, target: null, down: false, ally: true, caravan: true, level: G.level, tier: G.tier });
    }
    // where monsters strike at the wagon (one point either side, so they stand beside it, not in it)
    const sides = [1, -1].map((s) => ({ ally: true, caravan: true, wagon: true, side: s, x: L.x, z: L.z }));
    const v = { key: L.key, leg: L, ambush: ambushOf(L), merchant: M, w, animals, merchantBody: merchant, guards, sides, hp: WAGON_HP, foes: [], wheelTurn: 0 };
    for (const s of sides) s.view = v;
    for (const g of guards) g.view = v;
    views.set(L.key, v);
    return v;
  }
  function dropView(v) {
    // a fight left behind: the guards see it through (it counts as held, with the time it took)
    const f = fates.get(v.key);
    if (f?.fighting) endFight(f);
    creatures.removeWhere((m) => v.foes.includes(m) && !m.dead);
    scene.remove(v.w.g);
    for (const a of v.animals) { scene.remove(a); a.traverse((o) => { if (o.isMesh) o.geometry?.dispose(); }); }
    for (const g of v.guards) { scene.remove(g.body); unbuilt(g.body); }
    unbuilt(v.merchantBody);
    views.delete(v.key);
  }
  // free a built body's own shapes (the shared ones of a sculpted body are left)
  function unbuilt(holder) {
    if (!holder.userData.rig) return;
    holder.children[0].traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) o.geometry?.dispose(); });
  }

  // ---------- an ambush you are there for ----------
  function springAmbush(v, L, a) {
    fates.set(L.key, { lost: false, delay: 0, fighting: true, fought: 0, since: serverNow(), startedAt: serverNow() });
    const kinds = AMBUSHERS[L.route.region] || AMBUSHERS.heart;
    for (let i = 0; i < a.n; i++) {
      let kind = kinds[i % kinds.length];
      if (GOBLIN_LINE.includes(kind)) kind = GOBLIN_LINE[Math.min(5, Math.max(GOBLIN_LINE.indexOf(kind), stageForLevel(a.level)))];
      const ang = L.heading + (i / a.n) * Math.PI * 2, r = 16 + (i % 3) * 4;
      const m = creatures.spawnAt(kind, a.level, L.x + Math.sin(ang) * r, L.z + Math.cos(ang) * r, { keep: true, angry: true, hunting: true, caravanFoe: true, leash: { x: L.x, z: L.z, r: 70 } });
      if (m) v.foes.push(m);
    }
    const me = getPos(), d = Math.hypot(me.x - L.x, me.z - L.z);
    say(d < 120 ? `Ambush! Monsters fall on ${v.merchant.name}'s caravan. Help the guards drive them off!` : `You hear fighting on the road: monsters are attacking a merchant caravan ${d < 250 ? 'close by' : 'nearby'}!`, 'hurt');
  }
  function stepFight(v) {
    const f = fates.get(v.key);
    if (!f?.fighting) return;
    v.foes = v.foes.filter((m) => !m.dead && m.hp > 0 && creatures.list.includes(m));
    // each monster goes for the nearest thing of the caravan still standing
    const marks = [...v.sides, ...v.guards.filter((g) => !g.down)];
    for (const m of v.foes) {
      if (m.vs && marks.includes(m.vs) && !(m.vs.down)) continue;
      let best = null, bd = 1e9;
      for (const q of marks) { const d = Math.hypot(q.x - m.x, q.z - m.z); if (d < bd) { bd = d; best = q; } }
      if (best && bd < 45) m.vs = best;
    }
    if (!v.foes.length) {
      endFight(f);
      say(`The monsters are beaten! ${v.merchant.name}'s caravan rolls on toward ${stopName(v.leg.to)}`, 'exp');
    }
  }
  // (the time it stood still is added to how late it runs)
  function endFight(f) { f.delay += serverNow() - f.since; f.fighting = false; }
  // a monster's blow on the wagon or a guard (creatures.js: onHitAlly)
  function hurt(target, m) {
    const v = target.view;
    if (!v || !views.has(v.key)) return;
    const f = fates.get(v.key);
    if (target.wagon) {
      if (f?.lost) return;
      v.hp -= monsterHit(m.atk, m.level, 40);
      if (v.hp <= 0) loseWagon(v);
      return;
    }
    if (target.down) return;
    target.hp -= monsterHit(m.atk, m.level, target.level * 1.5);
    if (target.hp <= 0) {
      target.down = true;
      target.body.rotation.x = -Math.PI / 2; // (falls where they stand: out of the fight)
      if (m.vs === target) m.vs = null;
    }
  }
  function loseWagon(v) {
    const f = fates.get(v.key) || {};
    fates.set(v.key, { ...f, lost: true, fighting: false, at: v.leg.d / v.leg.route.len }); // (how far along its own road)
    for (const m of v.foes) if (m.vs?.view === v) m.vs = null;
    say(`${v.merchant.name}'s wagon is broken and its goods spilled on the road. The caravan is lost!`, 'hurt');
  }

  // ---------- placing it all each frame ----------
  function place(v, L, dt, t) {
    v.leg = L;
    const W = v.w;
    const y = surfaceAt(L.x, L.z);
    W.g.position.set(L.x, y, L.z);
    W.g.rotation.y = L.heading;
    // tip the bed with the slope under it (front wheels against back wheels)
    const fx = Math.sin(L.heading) * 1.6, fz = Math.cos(L.heading) * 1.6;
    const pitch = Math.atan2(surfaceAt(L.x - fx, L.z - fz) - surfaceAt(L.x + fx, L.z + fz), 3.2);
    W.body.rotation.set(L.lost ? 0 : pitch, 0, L.lost ? 1.25 : 0);
    W.body.position.y = L.lost ? 0.5 : 0;
    W.cover.visible = !L.lost;
    W.sacks.visible = L.lost;
    v.merchantBody.visible = !L.lost;
    const speed = L.moving ? SPEED : 0;
    v.wheelTurn += (speed * dt) / 0.62;
    for (const wh of W.wheels) wh.rotation.x = v.wheelTurn;
    // the animals in the shafts, ahead of it (gone off when it is lost)
    for (const a of v.animals) {
      a.visible = !L.lost;
      if (L.lost) continue;
      const s = Math.sin(L.heading), c = Math.cos(L.heading), ox = a.userData.off;
      const ax = L.x + s * 4.4 + c * ox, az = L.z + c * 4.4 - s * ox;
      a.position.set(ax, surfaceAt(ax, az), az);
      a.rotation.y = L.heading;
      animateAnimal(a, t, speed);
    }
    // the sides monsters strike at
    for (const sd of v.sides) { sd.x = L.x + Math.cos(L.heading) * 1.6 * sd.side; sd.z = L.z - Math.sin(L.heading) * 1.6 * sd.side; }
    // the guards: in their places round the wagon, or after the monsters
    const s = Math.sin(L.heading), c = Math.cos(L.heading);
    for (const g of v.guards) {
      g.body.visible = !L.lost;
      if (L.lost || g.down) { if (g.down) g.body.position.y = surfaceAt(g.x, g.z) + 0.25; continue; }
      g.swing = Math.max(0, g.swing - dt);
      if (g.target && (g.target.dead || g.target.hp <= 0 || Math.hypot(g.target.x - L.x, g.target.z - L.z) > FIGHT_R + 10)) g.target = null;
      if (!g.target && v.foes.length) g.target = v.foes.filter((m) => !m.dead && Math.hypot(m.x - L.x, m.z - L.z) < FIGHT_R).sort((a, b) => Math.hypot(a.x - g.x, a.z - g.z) - Math.hypot(b.x - g.x, b.z - g.z))[0] || null;
      const m = g.target;
      const tx = m ? m.x : L.x + c * g.slot.x + s * g.slot.z, tz = m ? m.z : L.z - s * g.slot.x + c * g.slot.z;
      const dx = tx - g.x, dz = tz - g.z, d = Math.hypot(dx, dz), reach = m ? m.radius + 1.1 : 0.3;
      let sp = 0;
      if (d > 40) { g.x = tx; g.z = tz; }
      else if (d > reach) { sp = Math.min(d * 2.5, m ? 6 : SPEED * 1.3); g.x += (dx / d) * sp * dt; g.z += (dz / d) * sp * dt; g.heading = Math.atan2(dx, dz); }
      else if (m) {
        g.heading = Math.atan2(dx, dz);
        if (g.swing === 0) { g.swing = 1.1; onBlow(m, Math.round(guardHit(g.tier) * (0.85 + Math.random() * 0.3))); }
      } else g.heading = L.heading;
      g.body.position.set(g.x, surfaceAt(g.x, g.z), g.z);
      g.body.rotation.y = g.heading;
      if (!isShown(g.body)) continue;
      const body = g.body.children[0];
      animateCharacter(body, t, sp / 1.4 * 1.6);
      const arm = body.userData.rig?.arms?.[0];
      if (arm && g.swing > 0.6) { const k = (1.1 - g.swing) / 0.5; arm.shoulder.rotation.x = -2.6 + k * 2.4; }
    }
  }

  // ---------- escort work (the job is kept on the character: data/caravans.mjs cleanEscort) ----------
  function tickEscort(me, t) {
    const c = game()?.character;
    const e = c?.caravan?.escort;
    if (!e) return setBeam(null);
    const L0 = legByKey(e.key, t);
    if (!L0) { c.caravan.escort = null; return setBeam(null); }
    const L = where(L0, t), M = merchantOf(L.route, L.k);
    const done = (text, kind = 'hurt') => { c.caravan.escort = null; game().touch('quests'); say(text, kind); setBeam(null); };
    if (L.lost) return done(e.joined ? `${M.name}'s caravan was lost on the road. There is no pay for this escort.` : `${M.name}'s caravan was set upon and lost before you reached it. The escort is over.`);
    if (!e.joined && t > L.depart + JOIN_LATE_MS) return done(`You never reached ${M.name}'s caravan: it left ${stopName(L.from)} without you. The escort is over.`);
    const near = Math.hypot(me.x - L.x, me.z - L.z) < ESCORT_R;
    if (t >= L.depart && L.onRoad && near && inWorld()) {
      if (!e.joined) say(`You fall in beside ${M.name}'s wagon. Stay with it to ${stopName(L.to)}`, 'note');
      e.joined = true; e.with += 1;
      if (e.with % 15 === 0) game().touch('quests');
    }
    const f = fates.get(L.key);
    if (f?.fought && near) e.fought = Math.max(e.fought, f.fought);
    if (!L.onRoad && t >= L.arrive) {
      const need = (L.route.travel / 1000) * ESCORT_SHARE;
      if (e.with < need) return done(`${M.name}'s caravan reached ${stopName(L.to)}, but you were not with it for enough of the road. No pay this time.`);
      const bonus = e.fought ? 1.25 : 1;
      const coins = Math.round(e.pay.coins * bonus), exp = Math.round(e.pay.exp * bonus);
      game().gainCoins(coins); game().gainExp(exp);
      return done(`${M.name} pays you at ${stopName(L.to)}: ${moneyWords(coins)} and ${exp.toLocaleString()} EXP${e.fought ? ' (with thanks for the fight on the road)' : ''}.`, 'exp');
    }
    // the pillar of light: over the waiting wagon, or over it on the road when you have fallen behind
    setBeam(near && t >= L.depart ? null : { x: Math.round(L.x / 25) * 25, z: Math.round(L.z / 25) * 25, name: `${M.name}'s caravan` });
  }
  function setBeam(b) {
    const key = b ? `${b.x},${b.z}` : '';
    if (key === beamKey) return;
    beamKey = key;
    beams.set(b ? [{ id: 'escort', x: b.x, z: b.z, name: b.name, colour: '#ffb347' }] : []);
  }

  // every frame
  function tick(dt, t) {
    const me = getPos(), at = serverNow();
    lookT -= dt;
    if (lookT <= 0) {
      lookT = LOOK_EVERY;
      // (looked for a little further out, as a wagon held up by a fight is behind its timetable)
      const want = inWorld() ? caravansNear(me.x, me.z, SEE_R + 1500, at).filter((L) => { const w = where(L, at), r = views.has(L.key) ? SEE_R * 1.2 : SEE_R; return Math.hypot(w.x - me.x, w.z - me.z) < r; }) : [];
      const keys = new Set(want.map((L) => L.key));
      for (const v of [...views.values()]) if (!keys.has(v.key)) dropView(v);
      for (const L of want) if (!views.has(L.key)) makeView(L);
      // forget old fights (a leg is over within a couple of hours)
      for (const [k, f] of fates) if (!f.fighting && !views.has(k) && at - (f.startedAt || 0) > 3 * 3600 * 1000) fates.delete(k);
    }
    for (const v of views.values()) {
      const L = where(v.leg, at);
      // its ambush, if you are here when it comes
      const a = !fates.has(v.key) && v.ambush;
      if (a && L.onRoad && at >= L.depart + a.ms && at < L.depart + a.ms + 4000) springAmbush(v, L, a);
      stepFight(v);
      place(v, where(v.leg, at), dt, t);
    }
    escortT -= dt;
    if (escortT <= 0) { escortT = 1; tickEscort(me, at); }
  }

  return {
    tick, hurt,
    // keep a body at p out of the caravans' guards (`off(x, z, r)`: world.js pushOffFolk's push)
    solid(p, off) { for (const v of views.values()) for (const g of v.guards) if (!g.down && Math.abs(g.x - p.x) < 2 && Math.abs(g.z - p.z) < 2) off(g.x, g.z, 0.36); },
    // the merchant you are close enough to trade with: { label, key, name, to, cargo } or null
    traderNear(x, z) {
      for (const v of views.values()) {
        const L = where(v.leg, serverNow());
        if (L.lost || L.fighting || Math.hypot(L.x - x, L.z - z) > TRADE_R) continue;
        return { label: `Trade with ${v.merchant.name}`, key: v.key, name: v.merchant.name, from: L.from, to: L.to, land: stopById(L.to)?.region, cargo: cargoOf(v.leg), resting: !L.onRoad };
      }
      return null;
    },
    // a monster you struck that belongs to a caravan's ambush: you are helping
    helped(m) { if (!m?.caravanFoe) return; for (const v of views.values()) if (v.foes.includes(m)) { const f = fates.get(v.key); if (f) f.fought = 1; } },
    debugList: () => [...views.values()].map((v) => { const L = where(v.leg, serverNow()); return { key: v.key, x: Math.round(L.x), z: Math.round(L.z), onRoad: L.onRoad, lost: L.lost, fighting: L.fighting, hp: v.hp,
      foes: v.foes.map((m) => ({ x: Math.round(m.x - L.x), z: Math.round(m.z - L.z), hp: m.hp, vs: m.vs ? (m.vs.wagon ? 'wagon' : 'guard') : null, state: m.state })),
      guards: v.guards.map((g) => ({ x: Math.round(g.x - L.x), z: Math.round(g.z - L.z), hp: g.hp, down: g.down, target: !!g.target })) }; }),
    debugAmbush(n = 4, level = 5) { const v = [...views.values()][0]; if (!v) return null; springAmbush(v, where(v.leg, serverNow()), { n, level }); return v.key; },
    dispose() { for (const v of [...views.values()]) dropView(v); beams.set([]); },
  };
}
