// Riding (see data/mounts.mjs): your own horse, donkey or camel. Call it (H, or from the bag) and
// it trots over to you; H or E beside it and you are in the saddle. While you ride, you move at the
// mount's pace (run to gallop), jump higher, and tire much more slowly; H or E again and you get off,
// and it waits there for you (even after you log out). You get off by yourself to go indoors or
// underground, to sit, to sleep, or when you fall.
// A tamed dragon or wyvern flies: Space climbs (it takes off from the ground), Shift dives down, and
// it lands when you dive onto the ground (rising land under it just lifts it). You can only get off once it has landed.
// Off its back, a tamed dragon or wyvern is your companion: it follows you about (on foot close by,
// through the sky to catch up), fights whatever you set it on or whatever attacks you, and breathes
// fire (or frost, or lightning) at it (world.js decides what it fights; this moves it and shows the breath).
import * as THREE from 'three';
import { ANIMALS } from '../data/animals.mjs';
import { MOUNTS, MOUNT_ITEMS } from '../data/mounts.mjs';
import { ITEMS } from '../data/items.mjs';
import { buildAnimal, animateAnimal } from './animalbody.js';
import { BEASTS } from '../data/beasts.mjs';
import { buildBeast, animateBeast, makeBreath } from './beasts.js';

const MOUNT_REACH = 3.2;  // how close you stand to get on
const COME_FROM = 22;     // a called mount appears this far behind you (out of sight) and trots over

const PACK_MAX = 5;       // how many more tamed creatures can come along with you, besides the one you ride

export function createRiding({ scene, game, say, getPos, getHeading, groundAt, canRide, riderHeight = () => 1.8, riderLegs = () => null }) {
  let horse = null;   // your mount, the one you ride: { item, id, a, m, root, x, z, heading, saddle, come }
  // Your other tamed creatures that are out with you (not ridden): they walk or fly along beside you,
  // and the dragons and wyverns among them fight for you, as your mount does when you are off its back.
  const pack = [];
  let riding = false;
  let flying = false; // (on a dragon or wyvern, up in the air)
  let checkT = 0, saveT = 0;
  const mouthAt = new THREE.Vector3();
  const r1 = (v) => Math.round(v * 10) / 10;
  const inPack = (item) => pack.findIndex((o) => o.item === item);
  const named = (o) => o.a.name.toLowerCase();

  // (H with nothing chosen: the first mount you own that is not already out as a companion)
  const ownedItem = (want) => (want && game.has(want) ? want : MOUNT_ITEMS.find((id) => game.has(id) && inPack(id) < 0) || MOUNT_ITEMS.find((id) => game.has(id)) || null);
  function remember() {
    game.character.mount = horse ? { item: horse.item, x: r1(horse.x), z: r1(horse.z) } : null;
    game.character.pack = pack.map((o) => ({ item: o.item, x: r1(o.x), z: r1(o.z) }));
    game.touch('bag');
  }
  function drop(o) { if (!o) return; endBreath(o); scene.remove(o.root); }
  function make(item, x, z, heading = 0) {
    drop(horse);
    horse = build(item, x, z, heading);
    return horse;
  }
  // the body of one of your tamed creatures, standing at (x, z)
  function build(item, x, z, heading = 0) {
    const id = ITEMS[item].mount;
    if (MOUNTS[id]?.beast) return buildBeastMount(item, id, x, z, heading);
    const a = ANIMALS[id];
    const { root, saddle, seatZ: sz } = saddledAnimal(id);
    // sized to its rider: a pony for a child or a short-legged dwarf or goblin, a great beast for a giant
    // (by height and by leg length, so the legs reach down its sides)
    const legs = riderLegs();
    const k = Math.max(0.55, Math.min(2.4, legs ? 0.5 * riderHeight() / 1.8 + 0.5 * legs / 0.9 : riderHeight() / 1.8));
    root.scale.setScalar(k);
    root.position.set(x, groundAt(x, z), z);
    root.rotation.y = heading;
    scene.add(root);
    return { item, id, a, m: MOUNTS[id], root, x, z, heading, saddle: saddle * k, seatZ: sz * k, k, come: false };
  }

  // a tamed dragon or wyvern, with a saddle of dragonhide just in front of its wings
  function buildBeastMount(item, id, x, z, heading) {
    const def = BEASTS[id];
    const root = buildBeast(def);
    const B = root.userData.beast;
    const bh = B.body.scale.y, bl = B.body.scale.z, bw = B.body.scale.x;
    const seatZ = bl * 0.55;
    const leather = new THREE.MeshStandardMaterial({ color: '#3a2014', roughness: 0.6 });
    const gold = new THREE.MeshStandardMaterial({ color: '#c8a040', metalness: 0.8, roughness: 0.3 });
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; B.beast.add(o); return o; };
    add(new THREE.BoxGeometry(bw * 0.7, 0.12, 1.1), leather, 0, bh * 0.98, seatZ);
    add(new THREE.BoxGeometry(bw * 0.5, 0.35, 0.1), leather, 0, bh * 0.98 + 0.15, seatZ + 0.55);
    add(new THREE.BoxGeometry(bw * 0.6, 0.3, 0.1), leather, 0, bh * 0.98 + 0.12, seatZ - 0.55);
    // (a girth strap round its chest, with gold buckles)
    const strap = add(new THREE.TorusGeometry(1, 0.06, 6, 24), leather, 0, 0, seatZ); strap.scale.set(bw * 1.02, bh * 1.02, 1); strap.rotation.y = 0;
    for (const sd of [-1, 1]) add(new THREE.BoxGeometry(0.06, 0.18, 0.18), gold, sd * bw * 1.02, 0, seatZ);
    root.position.set(x, groundAt(x, z), z);
    root.rotation.y = heading;
    scene.add(root);
    return { item, id, a: { name: def.name }, m: MOUNTS[id], root, x, z, heading, saddle: B.y0 + bh * 0.98 + 0.1, seatZ, come: false, beast: true, air: 0, reach: def.len * 0.3 + 2.5 };
  }
  // the one you rode until now stays out with you, as a companion (if there is room for it)
  function toPack(o) {
    if (!o) return false;
    o.goal = null; o.come = false;
    if (game.has(o.item) && pack.length < PACK_MAX && inPack(o.item) < 0) { pack.push(o); return true; }
    drop(o);
    return false;
  }

  // H: get on or off your mount, or call it
  function toggle(want = null) {
    if (riding) { if (flying) { say('Land first: hold Shift to fly down', 'note'); return 'no'; } dismount(); return 'off'; }
    const p = getPos();
    const item = ownedItem(want || horse?.item);
    if (!item) return 'none'; // (world.js then points the way to the nearest Farm Stand)
    const why = canRide();
    if (why) { say(why, 'note'); return 'no'; }
    if (horse && horse.item === item && Math.hypot(horse.x - p.x, horse.z - p.z) < (horse.reach || MOUNT_REACH)) { mount(); return 'on'; }
    call(item);
    return 'called';
  }
  // choose which of your tamed creatures to ride, and call it over (the last one stays out as a companion)
  function call(item) {
    const p = getPos(), h = getHeading();
    const beast = MOUNTS[ITEMS[item].mount]?.beast;
    let kept = null;
    if (horse && horse.item !== item) { kept = horse; if (!toPack(horse)) kept = null; horse = null; }
    const at = inPack(item);
    if (at >= 0) horse = pack.splice(at, 1)[0];
    if (!horse || horse.item !== item || Math.hypot(horse.x - p.x, horse.z - p.z) > 150) {
      const from = beast ? 90 : COME_FROM; // (a dragon comes down out of the sky)
      const x = p.x - Math.sin(h) * from, z = p.z - Math.cos(h) * from;
      make(item, x, z, h);
      if (beast) horse.air = 45;
    }
    horse.goal = null;
    horse.come = true;
    remember();
    const also = kept ? ` Your ${named(kept)} stays with you as a companion.` : '';
    say((beast ? `You call, and your ${named(horse)} answers from the sky. Press H or E beside it to climb on` : `You whistle. Your ${named(horse)} trots over. Press H or E beside it to get on`) + '.' + also, 'note');
  }
  // bring one of your tamed creatures along as a companion (not to ride), or send it home again
  function bring(item) {
    if (!game.has(item) || ITEMS[item]?.kind !== 'mount') return 'none';
    if (horse?.item === item) return 'mount';
    if (inPack(item) >= 0) return 'already';
    if (pack.length >= PACK_MAX) { say(`You already have ${PACK_MAX} companions out with you besides your mount. Send one home first`, 'note'); return 'full'; }
    const p = getPos(), h = getHeading();
    const beast = MOUNTS[ITEMS[item].mount]?.beast;
    const from = beast ? 90 : COME_FROM;
    const o = build(item, p.x - Math.sin(h) * from, p.z - Math.cos(h) * from, h);
    if (beast) o.air = 45;
    pack.push(o);
    remember();
    say(beast ? `Your ${named(o)} comes down out of the sky to fly beside you. It fights for you, but your mount is the one you ride` : `Your ${named(o)} comes along beside you`, 'note');
    return 'ok';
  }
  function sendHome(item) {
    const at = inPack(item);
    if (at < 0) return 'none';
    const o = pack.splice(at, 1)[0];
    drop(o);
    remember();
    say(`Your ${named(o)} goes home. Bring it along again from your bag`, 'note');
    return 'ok';
  }
  function mount() {
    if (!horse) return;
    riding = true;
    horse.come = false;
    flying = false;
    say(horse.beast ? `You climb onto your ${named(horse)}. Space to take off and climb, Shift to dive; it lands when it touches the ground. H gets you off once you have landed. It attacks whatever you attack` : `You climb into the saddle. Run to ${horse.id === 'donkey' ? 'trot' : 'gallop'}; H gets you off`, 'exp');
  }
  function dismount(quiet = false) {
    if (!riding) return;
    riding = false; flying = false;
    remember();
    if (horse.beast) horse.goal = null;
    if (!quiet) say(horse.beast ? `You get off your ${named(horse)}. It stays by your side and fights for you` : `You get off your ${named(horse)}. It waits here for you`, 'note');
  }
  // E beside your mount gets you on
  function interact() {
    if (riding) { if (flying) { say('Land first: hold Shift to fly down', 'note'); return true; } dismount(); return true; }
    const p = getPos();
    if (!horse || Math.hypot(horse.x - p.x, horse.z - p.z) > (horse.reach || MOUNT_REACH) || !game.has(horse.item)) return false;
    const why = canRide();
    if (why) { say(why, 'note'); return true; }
    mount();
    return true;
  }
  // The realm's keepers (Admin Board) send a pet to you, or home: it comes now (unless you are on
  // it), or it leaves the world (still yours: it comes when called). Not while you fly on it.
  function come(item) {
    if (!game.has(item)) return 'none';
    if (riding && horse?.item === item) return 'riding';
    if (inPack(item) >= 0) { const o = pack[inPack(item)], p = getPos(); o.x = p.x + 4; o.z = p.z + 4; return 'called'; }
    if (riding) dismount(true);
    call(item);
    return 'called';
  }
  const flyingOn = (item) => !!(riding && flying && (!item || horse?.item === item));
  function putAway(item) {
    if (flyingOn(item)) return 'flying';
    if (item && inPack(item) >= 0) { drop(pack.splice(inPack(item), 1)[0]); remember(); return 'ok'; }
    if (horse && (!item || horse.item === item)) {
      if (riding) { riding = false; flying = false; }
      drop(horse);
      horse = null;
      remember();
      return 'ok';
    }
    if (game.character.mount && (!item || game.character.mount.item === item)) { game.character.mount = null; game.touch('bag'); return 'ok'; }
    return 'none';
  }
  // a tamed animal becomes yours where it stands (your mount now; the one before stays out as a companion)
  function adopt(item, x, z, heading) {
    if (riding) dismount(true);
    const at = inPack(item);
    if (at >= 0) drop(pack.splice(at, 1)[0]);
    if (horse && horse.item !== item) toPack(horse); else drop(horse);
    horse = build(item, x, z, heading);
    remember();
  }

  // every frame; `speed` is how fast you are moving (m/s)
  function tick(dt, t, speed, airborne) {
    for (const o of [horse, ...pack]) {
      if (!o) continue;
      if (o.fx) tickBreath(o, dt, t);
      // (a bite, a rake of the claws, a sweep of the tail: see strike)
      o.lunge = Math.max(0, (o.lunge || 0) - dt);
      o.claw = Math.max(0, (o.claw || 0) - dt);
      o.swipe = Math.max(0, (o.swipe || 0) - dt);
    }
    checkT -= dt;
    if (checkT <= 0) {
      checkT = 1;
      // sold it or gave it away: it is not yours any more
      for (let i = pack.length - 1; i >= 0; i--) if (!game.has(pack[i].item)) { drop(pack[i]); pack.splice(i, 1); remember(); }
      if (horse && !game.has(horse.item)) { if (riding) riding = false; drop(horse); horse = null; remember(); }
    }
    pack.forEach((o, i) => tickPal(o, i + 1, dt, t));
    if (horse) tickMount(dt, t, speed, airborne);
    saveT -= dt;
    if (saveT <= 0 && (horse || pack.length)) { saveT = 15; remember(); }
  }
  const beastLook = (o) => ({ open: !!o.fx || o.lunge > 0, swipe: o.swipe > 0 ? Math.sin((o.swipe / 0.6) * Math.PI) : 0, claw: o.claw > 0 ? Math.sin((o.claw / 0.5) * Math.PI) : 0 });
  function tickMount(dt, t, speed, airborne) {
    if (riding) {
      const p = getPos();
      const turn = Math.atan2(Math.sin(getHeading() - horse.heading), Math.cos(getHeading() - horse.heading));
      horse.x = p.x; horse.z = p.z; horse.heading = getHeading();
      horse.root.position.set(p.x, p.y, p.z);
      horse.root.rotation.y = horse.heading;
      if (horse.beast) animateBeast(horse.root, t, { air: flying ? 6 : 0, speed: flying ? 0 : speed, bank: flying ? Math.max(-0.5, Math.min(0.5, -turn / Math.max(dt, 0.001) * 0.25)) : 0, pitch: flying ? Math.max(-0.35, Math.min(0.35, -(horse.vy || 0) * 0.02)) : 0, ...beastLook(horse) });
      else animateAnimal(horse.root, t, airborne ? horse.m.walk : speed);
      return;
    }
    let s = 0;
    if (horse.come) {
      const p = getPos();
      const dx = p.x - horse.x, dz = p.z - horse.z, d = Math.hypot(dx, dz);
      const stop = horse.beast ? horse.reach - 1 : 2.4;
      if (d < stop) { horse.come = false; horse.air = 0; remember(); }
      else {
        horse.heading = Math.atan2(dx, dz);
        if (horse.beast) {
          // gliding down out of the sky to land beside you
          s = Math.min(horse.m.fly * 0.6, d * 0.8 + 2);
          horse.air = Math.max(0, Math.min(horse.air, (d - stop) * 0.5));
        } else s = Math.min(d > 8 ? horse.m.run * 0.6 : horse.m.walk * 0.6, d);
        horse.x += Math.sin(horse.heading) * s * dt; horse.z += Math.cos(horse.heading) * s * dt;
      }
    }
    if (horse.beast) {
      if (!horse.come) s = follow(horse, 0, dt);
      horse.root.position.set(horse.x, groundAt(horse.x, horse.z) + (horse.air || 0), horse.z);
      horse.root.rotation.y = horse.heading;
      animateBeast(horse.root, t, { air: horse.air || 0, speed: horse.air > 0.8 ? 0 : s, lunge: horse.lunge, ...beastLook(horse) });
      return;
    }
    horse.root.position.set(horse.x, groundAt(horse.x, horse.z), horse.z);
    horse.root.rotation.y = horse.heading;
    animateAnimal(horse.root, t, s);
  }
  // a companion from your pack (number `slot`): it keeps beside you, a little apart from the others
  function tickPal(o, slot, dt, t) {
    if (o.beast) {
      const s = follow(o, slot, dt);
      o.root.position.set(o.x, groundAt(o.x, o.z) + (o.air || 0), o.z);
      o.root.rotation.y = o.heading;
      animateBeast(o.root, t, { air: o.air || 0, speed: o.air > 0.8 ? 0 : s, lunge: o.lunge, ...beastLook(o) });
      return;
    }
    // a horse, donkey or camel walks along behind you (and catches up at a run)
    const p = getPos(), h = getHeading();
    if (Math.hypot(p.x - o.x, p.z - o.z) > 150) { o.x = p.x - Math.sin(h) * COME_FROM; o.z = p.z - Math.cos(h) * COME_FROM; }
    const side = slot % 2 ? 1 : -1;
    const gx = p.x - Math.sin(h) * (2 + slot) + Math.cos(h) * side * 1.6, gz = p.z - Math.cos(h) * (2 + slot) - Math.sin(h) * side * 1.6;
    const dx = gx - o.x, dz = gz - o.z, d = Math.hypot(dx, dz);
    let s = 0;
    if (d > 1.2) {
      s = Math.min(d > 10 ? o.m.run * 0.8 : o.m.walk, d * 2);
      o.heading = Math.atan2(dx, dz);
      o.x += Math.sin(o.heading) * s * dt; o.z += Math.cos(o.heading) * s * dt;
    }
    o.root.position.set(o.x, groundAt(o.x, o.z), o.z);
    o.root.rotation.y = o.heading;
    animateAnimal(o.root, t, s);
  }

  // A dragon off your back (your mount when you are not on it, or one of your pack): it keeps near
  // you, or goes after the foe world.js gives it (`goal`). Close by it walks; to catch up, or to reach
  // a foe far off, it takes to the air. Each one in the pack keeps its own place a little to one side.
  function follow(o, slot, dt) {
    const p = getPos(), h = getHeading();
    if (Math.hypot(p.x - o.x, p.z - o.z) > 250) {
      // left far behind: it comes after you through the sky
      o.x = p.x - Math.sin(h) * 60; o.z = p.z - Math.cos(h) * 60; o.air = Math.max(o.air || 0, 30);
    }
    const g = o.goal;
    let gx = p.x, gz = p.z, stop = o.reach + 3;
    if (g) { gx = g.x; gz = g.z; stop = g.r; }
    else if (slot > 0) {
      // (behind you and off to one side, so your companions don't stand on each other)
      const a = h + Math.PI + (slot % 2 ? 0.9 : -0.9), r = o.reach + 4 + slot * 3;
      gx = p.x + Math.sin(a) * r; gz = p.z + Math.cos(a) * r; stop = 2;
    }
    const dx = gx - o.x, dz = gz - o.z, d = Math.hypot(dx, dz);
    const wantAir = g ? (g.air ?? (d > stop + 25 ? 10 : 0)) : d > 35 ? 14 : 0;
    o.air = Math.max(0, (o.air || 0) + (wantAir - (o.air || 0)) * Math.min(1, dt * 1.5));
    const want = Math.atan2(dx, dz);
    const turn = Math.atan2(Math.sin(want - o.heading), Math.cos(want - o.heading));
    let s = 0;
    if (d > stop) {
      s = o.air > 3 ? Math.min(o.m.fly * 0.85, (d - stop) * 1.2 + 4) : Math.min(o.m.run, (d - stop) * 1.5 + 1);
      o.heading += turn * Math.min(1, dt * 4);
      o.x += Math.sin(o.heading) * s * dt; o.z += Math.cos(o.heading) * s * dt;
    } else if (g) o.heading += turn * Math.min(1, dt * 4); // (it faces its foe)
    else if (slot === 0 && d > 1) o.heading += turn * Math.min(1, dt * 1.5); // (or you)
    else if (slot > 0) { const th = Math.atan2(Math.sin(h - o.heading), Math.cos(h - o.heading)); o.heading += th * Math.min(1, dt * 1.5); }
    return s;
  }
  const which = (i = 0) => (i === 0 ? horse : pack[i - 1]) || null;
  // its breath, from its jaws towards `to` ({ x, y, z }), for a moment; a Peak Wyvern has none and bites
  function breathe(to, secs = 1.2, o = horse) {
    if (!o?.beast) return false;
    const kind = BEASTS[o.id].breath;
    o.lunge = 0.35;
    if (!kind) return false;
    endBreath(o);
    const big = BEASTS[o.id].shape === 'dragon';
    o.fx = { g: makeBreath(kind, big ? 19 : 13, big ? 3 : 2), t: secs, to };
    scene.add(o.fx.g);
    return true;
  }
  // one of its attacks, for you to see: 'breath', 'bite', 'claws' or 'tail' (world.js deals the damage)
  function strike(how, to, i = 0) {
    const o = which(i);
    if (!o?.beast) return false;
    if (how === 'breath') return breathe(to, 1.2, o);
    if (how === 'tail') o.swipe = 0.6;
    else if (how === 'claws') { o.claw = 0.5; o.lunge = 0.2; }
    else o.lunge = 0.35;
    return true;
  }
  function endBreath(o = horse) { if (!o?.fx) return; scene.remove(o.fx.g); o.fx.g.userData.dispose(); o.fx = null; }
  function tickBreath(o, dt, t) {
    const f = o.fx;
    f.t -= dt;
    if (f.t <= 0) { endBreath(o); return; }
    o.root.updateMatrixWorld(true);
    o.root.userData.beast.mouth.getWorldPosition(mouthAt);
    f.g.position.copy(mouthAt);
    const to = typeof f.to === 'function' ? f.to() : f.to;
    f.g.lookAt(to.x, to.y, to.z);
    f.g.userData.tick(t);
  }

  // bring back the mount you left out last time, and the companions that were with you
  function restore() {
    const s = game.character.mount;
    if (s && game.has(s.item) && Number.isFinite(s.x)) make(s.item, s.x, s.z, 0);
    const p = getPos();
    for (const q of Array.isArray(game.character.pack) ? game.character.pack : []) {
      if (!q || !ITEMS[q.item] || ITEMS[q.item].kind !== 'mount' || !game.has(q.item) || q.item === horse?.item || inPack(q.item) >= 0 || pack.length >= PACK_MAX) continue;
      pack.push(build(q.item, Number.isFinite(q.x) ? q.x : p.x + 6, Number.isFinite(q.z) ? q.z : p.z + 6, 0));
    }
  }

  // Flying (on a dragon or wyvern): Space climbs, and takes off from the ground; Shift dives; it lands
  // when it reaches the ground. Gives the rider's new height.
  function fly(dt, up, down, ground, y) {
    if (!riding || !horse.beast) return y;
    if (up && !flying) { flying = true; say(`Your ${named(horse)} spreads its wings and leaps into the sky!`, 'exp'); }
    if (!flying) return ground;
    const want = up ? 18 : down ? -22 : 0;
    horse.vy = (horse.vy || 0) + (want - (horse.vy || 0)) * Math.min(1, dt * 3);
    let ny = Math.min(ground + 600, y + horse.vy * dt);
    // it only lands when you dive down onto the ground; rising land (a slope, a crater's rim) just
    // lifts it up, so it keeps flying over the mountains
    if (down && ny <= ground + 0.4) { ny = ground; flying = false; horse.vy = 0; say('You land', 'note'); }
    else if (ny < ground + 2) { ny = Math.min(ground + 2, Math.max(ny, ground) + dt * 30); if (horse.vy < 0) horse.vy = 0; }
    return ny;
  }

  // what world.js needs to know of one dragon or wyvern (number i: 0 is your mount, 1… your pack)
  const sum = (o, i) => ({ i, item: o.item, id: o.id, x: o.x, z: o.z, y: o.root.position.y, air: i === 0 && riding ? (flying ? 6 : 0) : o.air || 0, heading: o.heading, riding: i === 0 && riding, len: BEASTS[o.id].len, breath: BEASTS[o.id].breath || null, reach: o.reach });
  return {
    toggle, interact, adopt, tick, restore, dismount, fly, come, putAway, flyingOn, bring, sendHome,
    get riding() { return riding; },
    get flying() { return riding && flying; },
    // a dragon or wyvern (it flies)
    flyer: () => !!(riding && horse.beast),
    // how much faster than on foot: walking and running
    pace: (running, walk, run) => (riding ? (flying ? (running ? horse.m.fly / run : horse.m.fly / walk) : running ? horse.m.run / run : horse.m.walk / walk) : 1),
    jump: () => (riding ? horse.m.jump : null),
    saddle: () => (riding ? horse.saddle : 0),
    animal: () => horse?.root || null, // (its body, for seatRider)
    seatZ: () => (riding ? horse.seatZ : 0),
    // the mount's legs reach out further than yours
    radius: () => (riding ? (horse.beast ? 1.5 : 0.7) : 0),
    // your horse, donkey or camel (ridden or waiting), for players close by to see
    seen: () => (horse && !horse.beast && game.has(horse.item) ? { k: `m:${horse.id}`, x: horse.x, y: horse.root.position.y, z: horse.z, h: horse.heading, air: 0, s: horse.k } : null),
    // your companions out with you, for players close by to see too
    packSeen: () => pack.map((o) => ({ k: o.beast ? o.id : `m:${o.id}`, x: o.x, y: o.root.position.y, z: o.z, h: o.heading, air: o.air || 0, s: o.k || 0 })),
    mount: () => (horse ? { item: horse.item, id: horse.id, x: horse.x, z: horse.z, riding, coming: horse.come } : null),
    // the items of the companions out with you (for the bag: which are out, and which one you ride)
    pack: () => pack.map((o) => o.item),
    // your dragon or wyvern, ridden or at your side (for world.js: what it fights, and what others see)
    companion: () => (horse?.beast && game.has(horse.item) ? sum(horse, 0) : null),
    // every dragon and wyvern with you: your mount (0, ridden or not) and those in your pack
    beasts: () => [horse?.beast && game.has(horse.item) ? sum(horse, 0) : null, ...pack.map((o, k) => (o.beast ? sum(o, k + 1) : null))].filter(Boolean),
    setGoal(g, i = 0) { const o = which(i); if (o?.beast) o.goal = g; },
    breathe, // (to, secs)
    strike, // (how, to, i)
    clear() { for (const o of [horse, ...pack]) drop(o); pack.length = 0; horse = null; riding = false; flying = false; },
  };
}

// A horse, donkey or camel with a saddle and a blanket on its back (on the moving body, so they rise
// and fall with the gait). Gives the animal, the saddle's height and how far forward its seat is
// (unscaled). Also used to draw other players' mounts (others.js).
export function saddledAnimal(id) {
  const root = buildAnimal(ANIMALS[id]);
  const p = root.userData.beast;
  root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(p.body);
  const by = p.body.position.y;
  const top = bb.max.y - by, W = (bb.max.x - bb.min.x) / 2, len = bb.max.z - bb.min.z;
  const sz = len * 0.04; // a little in front of the middle of the back
  const leather = new THREE.MeshStandardMaterial({ color: '#5a3018', roughness: 0.6 });
  const blanket = new THREE.MeshStandardMaterial({ color: id === 'camel' ? '#8a2a3a' : '#2a4a7a', roughness: 0.95 });
  const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; p.body.add(o); return o; };
  const cloth = add(new THREE.CylinderGeometry(W * 1.06, W * 1.06, len * 0.3, 18, 1, true, -Math.PI * 0.62, Math.PI * 1.24), blanket, 0, top - W * 1.06 + 0.02, sz);
  cloth.rotation.x = Math.PI / 2; cloth.material.side = THREE.DoubleSide;
  add(new THREE.BoxGeometry(W * 0.95, 0.09, len * 0.2), leather, 0, top + 0.05, sz);
  add(new THREE.BoxGeometry(W * 0.7, 0.14, 0.07), leather, 0, top + 0.1, sz + len * 0.1);  // the pommel
  add(new THREE.BoxGeometry(W * 0.8, 0.12, 0.07), leather, 0, top + 0.09, sz - len * 0.1); // the cantle
  // the stirrups, each on a leather strap from the saddle (seatRider hangs them where the rider's feet are)
  const stirrups = [];
  for (const s of [-1, 1]) {
    const strap = add(new THREE.BoxGeometry(0.03, 1, 0.05), leather, s * W * 0.98, top * 0.7, sz);
    strap.scale.y = top * 0.55;
    const ring = add(new THREE.TorusGeometry(0.06, 0.012, 6, 12), new THREE.MeshStandardMaterial({ color: '#9a9a9a', metalness: 0.8, roughness: 0.3 }), s * W * 1.02, top * 0.42, sz);
    ring.rotation.y = Math.PI / 2;
    stirrups.push({ side: s, strap, ring });
  }
  const saddle = by + top + 0.1;
  // the shape of its barrel (an oval along its length, on the moving body), for the rider's legs to go round
  root.userData.seat = {
    stirrups, top, sz, W, Hh: (bb.max.y - bb.min.y) / 2,
    cx: (bb.min.x + bb.max.x) / 2 - p.body.position.x, cy: (bb.min.y + bb.max.y) / 2 - by,
    z0: bb.min.z - p.body.position.z, z1: bb.max.z - p.body.position.z,
  };
  return { root, saddle, seatZ: sz };
}

// The rider's pose: sitting astride, knees bent round the horse's sides, hands forward on the reins.
// This is the plain pose (on a dragon, or before the legs are fitted to a horse: see seatRider).
// The rest values of what it turns are kept on each leg (leg.ride); the walk puts them back
// (walkCycle in model.js), so the legs are straight again as soon as you get off.
export function poseRide(rig, legs = null) {
  if (!rig.legs || !rig.arms) return;
  rig.legs.forEach((leg, i) => {
    leg.ride ??= { y: leg.hip.rotation.y, z: leg.hip.rotation.z, az: leg.ankle ? leg.ankle.rotation.z : 0 };
    const f = legs?.[i];
    if (f) {
      leg.hip.rotation.set(f[0], f[1], f[2]);
      leg.knee.rotation.x = f[3];
    } else {
      leg.hip.rotation.x = -0.8;
      leg.hip.rotation.z = (i === 0 ? -1 : 1) * 0.38;
      leg.knee.rotation.x = 1.05;
    }
    // the foot flat in the stirrup, toes forward
    if (leg.ankle) {
      leg.ankle0 ??= leg.ankle.rotation.x;
      leg.ankle.rotation.x = leg.ankle0 - (leg.hip.rotation.x + leg.knee.rotation.x) * 0.85;
      leg.ankle.rotation.z = leg.ride.az - leg.hip.rotation.z * 0.8;
    }
  });
  // upright, hands low and forward over the pommel, holding the reins
  for (const arm of rig.arms) { arm.shoulder.rotation.x = -0.2; if (arm.elbow) arm.elbow.rotation.x = -1.2; }
}

// Sitting properly on a saddled horse, donkey or camel (`mount` = its root, from saddledAnimal): each leg
// goes over the saddle and down the animal's side, knee against the saddle flap, foot in the stirrup
// low on its flank. Bodies differ (a dwarf's short legs, a giant's long ones, other leg shapes), so the
// legs are fitted to this rider on this animal the first time, by trying small turns of the hip and knee
// until the foot is as low as it reaches and no part of the leg goes into the animal; the fit is kept
// (on the rig) and the stirrups are hung where the feet are. Call after the body is placed in the saddle.
export function seatRider(body, mount) {
  const rig = body.userData.rig;
  const seat = mount?.userData.seat;
  if (!rig?.legs || !rig.arms || !seat || !rig.legs.every((l) => l.knee)) { if (rig) poseRide(rig); return; }
  const key = `${mount.uuid}:${mount.scale.x.toFixed(3)}`;
  if (rig.rideFit?.key !== key) {
    // (only once the body is really on its back: the moment you get on, it may not be under you yet)
    mount.updateMatrixWorld(true);
    body.updateMatrixWorld(true);
    const h = mount.userData.beast.body.worldToLocal(rig.legs[0].hip.getWorldPosition(_v));
    if (Math.abs(h.x - seat.cx) > seat.W || h.z < seat.z0 || h.z > seat.z1 || h.y < seat.cy) { poseRide(rig); return; }
    rig.rideFit = { key, legs: fitLegs(body, rig, mount, seat) };
  }
  poseRide(rig, rig.rideFit.legs);
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
function fitLegs(body, rig, mount, seat) {
  const B = mount.userData.beast.body;
  mount.updateMatrixWorld(true);
  body.updateMatrixWorld(true);
  const { W, Hh, cx, cy, z0, z1, sz } = seat;
  // where a point of the leg is, in the animal's body (its own size, before scaling to the rider)
  const at = (o, y = 0) => B.worldToLocal(o.localToWorld(_v.set(0, y, 0)));
  // how far inside the animal's barrel a point is (0 when outside it)
  const inside = (p) => {
    if (p.z < z0 || p.z > z1) return 0;
    const r = Math.hypot((p.x - cx) / W, (p.y - cy) / Hh);
    return Math.max(0, 1.1 - r);
  };
  const out = [];
  rig.legs.forEach((leg, i) => {
    const hipAt = at(leg.hip).clone();
    const side = Math.sign(hipAt.x - cx) || (i === 0 ? -1 : 1);
    const footY = cy - Hh * 0.5; // the stirrup hangs low on its flank...
    const footZ = sz + (z1 - z0) * 0.02; // ...just under the seat
    const foot = () => (leg.ankle ? at(leg.ankle) : at(leg.knee, -(leg.shinLen || 0.4)));
    const cost = () => {
      leg.hip.updateMatrixWorld(true);
      let c = 0;
      const k = at(leg.knee).clone();
      for (const t of [0.35, 0.7]) c += inside(_w.copy(hipAt).lerp(k, t)) ** 2 * 60;
      c += inside(k) ** 2 * 60;
      const f = foot().clone();
      for (const t of [0.5]) c += inside(_w.copy(k).lerp(f, t)) ** 2 * 60;
      c += inside(f) ** 2 * 60;
      c += ((f.y - footY) / Hh) ** 2 + ((f.z - footZ) / Hh) ** 2 * 0.6;
      c += ((f.x - cx) * side / W - 1.25) ** 2 * 0.15; // the foot just out from its side
      c += ((k.z - hipAt.z) / Hh) ** 2 * 0.05; // the knee not far forward or back
      c += leg.hip.rotation.y ** 2 * 0.25; // (toes forward, not turned out)
      return c;
    };
    // start from the plain pose, then improve it
    const q = [-0.8, 0, (i === 0 ? -1 : 1) * 0.38, 1.05];
    const lo = [-1.6, -0.6, -1.3, 0], hi = [0.4, 0.6, 1.3, 2.2];
    const apply = () => { leg.hip.rotation.set(q[0], q[1], q[2]); leg.knee.rotation.x = q[3]; };
    apply();
    let best = cost(), step = 0.25;
    for (let round = 0; round < 120 && step > 0.004; round++) {
      let better = false;
      for (let j = 0; j < 4; j++) {
        for (const d of [step, -step]) {
          const was = q[j];
          q[j] = Math.min(hi[j], Math.max(lo[j], was + d));
          apply();
          const c = cost();
          if (c < best - 1e-7) { best = c; better = true; break; }
          q[j] = was;
          apply();
        }
      }
      if (!better) step *= 0.6;
    }
    out.push(q.slice());
    // hang the stirrup on this side where the foot is
    const st = seat.stirrups.find((s) => s.side === side);
    if (st) {
      leg.hip.updateMatrixWorld(true);
      const f = foot();
      st.ring.position.set(f.x, f.y - 0.03, f.z);
      const topY = seat.top + 0.02;
      st.strap.scale.y = Math.max(0.05, topY - f.y);
      st.strap.position.set(f.x - side * 0.01, (topY + f.y) / 2, f.z);
    }
  });
  return out;
}
