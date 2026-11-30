// What the weather and the land do to you: lightning, tornadoes, the cold of a blizzard, trees
// brought down by a gale, rockslides off steep faces, quicksand and sinking bog, and floods in the
// gorges and along the rivers when it rains hard. (What the weather is: data/weather.mjs; how it
// looks: weatherfx.js; how it sounds: ../weathersound.js.)
//
// The weather, its lightning and its tornadoes are the same for everyone (they come from the shared
// clock). A bolt aimed at one player and a rockslide are passed on to the players near them, so
// they see it and must get clear of it too.
import * as THREE from 'three';
import { riverDistance } from '../data/world-layout.mjs';
import { KINDS, RAIN_OUT, CHILL, LIGHTNING, WINDFALL, ROCKSLIDE, FLOOD, QUICKSAND, TWISTER, paceIn, strikesIn, twistersNear, quicksandNear, weatherAt } from '../data/weather.mjs';
import { BREAKABLE } from './scenery.js';

const WORDS = {
  rain: 'Rain is falling. It puts out fires and waters the crops.',
  storm: 'A thunderstorm! Lightning strikes those in the open, in the water or under a tree. Get indoors or into a town.',
  snow: 'Snow is falling.',
  blizzard: 'A blizzard! It is hard going and the cold bites. Stay by a fire or get indoors.',
  sand: 'A sandstorm! You can barely see, and it is hard going.',
  ash: 'Ash is falling from the volcanoes.',
  fog: 'Fog closes in. Monsters see less far in it, and so do you.',
  heat: 'The heat is fierce: you tire and grow hungry faster until the sun is lower.',
  clear: 'The sky clears.',
};
const FALLS_OVER = new Set(['young', 'dead', 'pine', 'snowpine', 'oak', 'swamp']); // trees a gale can bring down
const TALL = (e) => BREAKABLE[e.kind] && e.kind !== 'bush' && e.kind !== 'reeds' && e.kind !== 'cactus' && e.mesh && (e.height || 0) > 2.5;
const waitFor = (mean) => -Math.log(1 - Math.random() * 0.999) * mean; // (a wait that averages `mean` seconds)
function seeded(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createHazards({ scene, fx, sound, colliders, land, wildfire, heightAt, say, hurt, toss, share, fireNear }) {
  const now = fx.now;
  const out = { pace: 1, driftX: 0, driftZ: 0, sunk: 0, water: -Infinity, stuck: false };
  const v = new THREE.Vector3(), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), q4 = new THREE.Quaternion();
  let lastMs = 0;

  // ---------- telling you the weather changed ----------
  let told = 'clear', seen = 'clear', seenFor = 0;
  function announce(dt) {
    const kind = now.kind === 'cloudy' ? 'clear' : now.kind;
    if (kind !== seen) { seen = kind; seenFor = 0; return; }
    seenFor += dt;
    if (seenFor < 5 || kind === told) return;
    told = kind;
    say(`${KINDS[kind][1]} ${WORDS[kind]}`.trim(), kind === 'storm' || kind === 'blizzard' || kind === 'sand' ? 'hurt' : 'note');
  }

  // ---------- lightning ----------
  const due = [];        // bolts on their way: { x, z, at (ms), mine }
  let aimed = null;      // the bolt gathering over you: { x, z, left }
  let exposed = 0, strikeAt = waitFor(LIGHTNING.every), rollIn = 4;
  function land_bolt(b, s) {
    const y = heightAt(b.x, b.z), d = Math.hypot(b.x - s.pos.x, b.z - s.pos.z);
    fx.strike(b.x, y, b.z);
    sound.thunder(d);
    // it sets a tree alight (the rain soon has it out again)
    if (Math.random() < 0.5) wildfire?.ignite(b.x, y + 2, b.z, 3);
    if (!s.outdoors || s.dead || s.safe) return;
    if (d < LIGHTNING.hit) { say('Lightning strikes you!', 'hurt'); hurt(LIGHTNING.share, 'lightning', 'lightning'); toss((s.pos.x - b.x) * 2, (s.pos.z - b.z) * 2, 4); }
    else if (d < LIGHTNING.near) { say('Lightning strikes beside you!', 'hurt'); hurt(LIGHTNING.nearShare, 'lightning', 'lightning'); }
  }
  function lightning(dt, ms, s) {
    // the storm's own bolts, the same for everyone under it
    if (now.thunder > 0.05 && lastMs) for (const b of strikesIn(s.pos.x, s.pos.z, lastMs, ms)) due.push(b);
    for (let i = due.length - 1; i >= 0; i--) if (ms >= due[i].at) { land_bolt(due[i], s); due.splice(i, 1); }
    // thunder rolling round the sky from bolts too far off to see (only heard: each player's own)
    if (now.thunder > 0.15 && (rollIn -= dt * (0.5 + now.thunder)) <= 0) { rollIn = 5 + Math.random() * 8; sound.thunder(700 + Math.random() * 1600); }
    // the bolt that picks you out: the longer you stand in the open under the storm, the surer it
    // comes (sooner in the air, in the water or in the saddle). Your hair stands on end first:
    // move away from the sparks and it misses.
    if (aimed) {
      aimed.left -= dt;
      if (aimed.left <= 0) { const b = { x: aimed.x, z: aimed.z }; aimed = null; share({ k: 'haz', h: 'bolt', x: Math.round(b.x * 10) / 10, z: Math.round(b.z * 10) / 10 }); land_bolt(b, s); }
      return;
    }
    if (now.thunder < 0.25 || !s.outdoors || s.safe || s.dead) return;
    exposed += dt * now.thunder * (s.flying ? 3 : s.swimming ? 2 : s.riding ? 1.3 : 1);
    if (exposed < strikeAt) return;
    exposed = 0; strikeAt = waitFor(LIGHTNING.every);
    // a tall tree close by takes the bolt instead (and the flash still jumps to you)
    const tree = colliders.near(s.pos.x, s.pos.z, LIGHTNING.tree).filter(TALL).sort((a, b) => Math.hypot(a.x - s.pos.x, a.z - s.pos.z) - Math.hypot(b.x - s.pos.x, b.z - s.pos.z))[0];
    aimed = { x: tree ? tree.x : s.pos.x, z: tree ? tree.z : s.pos.z, left: LIGHTNING.warn };
    fx.warnAt(aimed.x, heightAt(aimed.x, aimed.z), aimed.z, LIGHTNING.warn);
    sound.crackle();
    say(tree ? 'The air crackles: lightning is about to hit the tree. Get away from it!' : 'Your hair stands on end: lightning is about to strike. Move!', 'hurt');
  }

  // ---------- tornadoes ----------
  let twisters = [], twistAt = 0, warnedTwister = 0, thrownAt = -10, tornAt = 0;
  function tornadoes(dt, t, ms, s, fog) {
    if (t - twistAt > 2 || twisters.length) { if (t - twistAt > 0.05) { twistAt = t; twisters = twistersNear(s.pos.x, s.pos.z, ms); } }
    fx.showTwisters(s.outdoors ? twisters : [], t, fog);
    let roar = 0;
    for (const tw of twisters) {
      const dx = tw.x - s.pos.x, dz = tw.z - s.pos.z, d = Math.hypot(dx, dz) || 1;
      roar = Math.max(roar, tw.power * Math.max(0, 1 - d / 450));
      if (!s.outdoors || s.dead) continue;
      if (d < 700 && warnedTwister !== tw.id) { warnedTwister = tw.id; say('🌪️ A tornado! Run across its path, not ahead of it.', 'hurt'); }
      // it tears up the trees in its way
      if (d < 300 && t - tornAt > 0.4) {
        tornAt = t;
        const e = colliders.near(tw.x, tw.z, TWISTER.core + 2).find((c) => BREAKABLE[c.kind] && c.mesh && !c.falling);
        if (e) land.breakThing(e);
      }
      if (s.safe || s.helm) continue;
      const reach = TWISTER.pull * tw.power;
      if (d > reach) continue;
      // drawn in, and round: faster the nearer you are
      const pull = 9.5 * (1 - d / reach) ** 2 * tw.power;
      out.driftX += (dx / d) * pull - (dz / d) * pull * 0.6;
      out.driftZ += (dz / d) * pull + (dx / d) * pull * 0.6;
      if (d < TWISTER.core && t - thrownAt > 1.6) {
        thrownAt = t;
        say('The tornado picks you up and throws you!', 'hurt');
        const a = Math.random() * Math.PI * 2;
        toss(Math.cos(a) * 17, Math.sin(a) * 17, 13);
        hurt(TWISTER.share, 'a tornado', 'tornado');
      }
    }
    return roar;
  }

  // ---------- the cold ----------
  let chillT = 0, toldChill = false;
  function chill(dt, s) {
    const biting = now.snow * now.severe > CHILL.from && s.outdoors && !s.dead;
    if (!biting || fireNear(s.pos.x, s.pos.z, CHILL.fire)) { chillT = 0; toldChill = toldChill && biting; return; }
    chillT += dt;
    if (chillT < CHILL.every) return;
    chillT = 0;
    if (!toldChill) { toldChill = true; say('The cold is getting into your bones. Light a fire or find shelter.', 'hurt'); }
    hurt(CHILL.share, 'the cold', 'cold', 0.1); // (never below a tenth of your health)
  }

  // ---------- trees brought down by the wind ----------
  let windfallIn = waitFor(WINDFALL.every);
  const falling = []; // { e, base, t, dirX, dirZ, done }
  function windfall(dt, s) {
    if (now.wind > WINDFALL.from && s.outdoors && !s.dead && !s.safe && !falling.length) {
      windfallIn -= dt;
      if (windfallIn <= 0) {
        windfallIn = waitFor(WINDFALL.every);
        // one that would come down on you, if there is one; else any near
        const along = (e) => (s.pos.x - e.x) * now.wx + (s.pos.z - e.z) * now.wz, off = (e) => Math.abs((s.pos.x - e.x) * now.wz - (s.pos.z - e.z) * now.wx);
        const trees = colliders.near(s.pos.x, s.pos.z, WINDFALL.reach).filter((e) => FALLS_OVER.has(e.kind) && e.mesh && e.index != null && !e.burning && Math.hypot(e.x - s.pos.x, e.z - s.pos.z) > 2.5);
        const e = trees.find((c) => along(c) > 0 && along(c) < c.height && off(c) < 2) || trees[0];
        if (e) {
          e.falling = true;
          e.mesh.getMatrixAt(e.index, m4);
          falling.push({ e, base: m4.clone(), t: 0, dirX: now.wx, dirZ: now.wz, done: false });
          sound.creak(WINDFALL.warn);
          if (along(e) > -2 && along(e) < e.height + 2 && off(e) < 4) say('Crack! The wind is bringing a tree down. Get out from under it!', 'hurt');
        }
      }
    }
    for (let i = falling.length - 1; i >= 0; i--) {
      const f = falling[i], e = f.e;
      f.t += dt;
      const sway = WINDFALL.warn * 0.4, k = Math.min(1, Math.max(0, (f.t - sway) / (WINDFALL.warn - sway)));
      if (!f.done) {
        // it rocks, then goes over about its foot, away from the wind
        const angle = f.t < sway ? Math.sin(f.t * 14) * 0.03 : (Math.PI / 2 - 0.1) * k * k;
        const inv = m5.copy(e.mesh.matrixWorld).invert();
        const foot = v.set(e.x, e.y ?? heightAt(e.x, e.z), e.z).applyMatrix4(inv);
        const axis = new THREE.Vector3(f.dirZ, 0, -f.dirX).transformDirection(inv);
        m4.makeTranslation(foot.x, foot.y, foot.z).multiply(m5.makeRotationFromQuaternion(q4.setFromAxisAngle(axis, angle))).multiply(m5.makeTranslation(-foot.x, -foot.y, -foot.z)).multiply(f.base);
        e.mesh.setMatrixAt(e.index, m4);
        e.mesh.instanceMatrix.needsUpdate = true;
        if (k >= 1) {
          f.done = true;
          sound.crash();
          const along = (s.pos.x - e.x) * f.dirX + (s.pos.z - e.z) * f.dirZ, off = Math.abs((s.pos.x - e.x) * f.dirZ - (s.pos.z - e.z) * f.dirX);
          if (s.outdoors && !s.dead && !s.flying && along > 0 && along < e.height && off < 1.3) { say('The tree comes down on you!', 'hurt'); hurt(WINDFALL.share, 'a falling tree', 'tree'); }
        }
      } else if (f.t > WINDFALL.warn + 8) { land.breakThing(e); falling.splice(i, 1); } // (it lies a while, then it is gone)
    }
  }

  // ---------- rockslides ----------
  const ROCKS = ROCKSLIDE.rocks * 2;
  const rockMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#7d766c', flatShading: true }), ROCKS);
  rockMesh.count = 0;
  rockMesh.frustumCulled = false;
  rockMesh.castShadow = true;
  scene.add(rockMesh);
  const rocks = []; // { x, z, vx, vz, r, wait, age, spin, rest }
  let slideIn = waitFor(ROCKSLIDE.every), faceAt = 0, face = null, rockHitAt = -10;
  // the steep face you are standing under, if any: where up it the rocks would break loose
  function faceAbove(pos) {
    const h0 = heightAt(pos.x, pos.z);
    let best = null;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      const h1 = heightAt(pos.x + dx * 18, pos.z + dz * 18), h2 = heightAt(pos.x + dx * 36, pos.z + dz * 36);
      if (h2 - h0 > 16 && h1 - h0 > 5 && h2 - h1 > 5 && (!best || h2 - h0 > best.rise)) best = { x: pos.x + dx * 36, z: pos.z + dz * 36, rise: h2 - h0 };
    }
    return best;
  }
  function startSlide(x, z, seed) {
    if (rocks.length + ROCKSLIDE.rocks > ROCKS) return;
    const rnd = seeded(seed);
    for (let i = 0; i < ROCKSLIDE.rocks; i++) rocks.push({ x: x + (rnd() - 0.5) * 12, z: z + (rnd() - 0.5) * 12, vx: 0, vz: 0, r: 0.6 + rnd() * 0.9, wait: ROCKSLIDE.warn + rnd() * 2.2, age: 0, spin: rnd() * 6, rest: 0 });
    sound.rumble(ROCKSLIDE.warn + 9, Math.hypot(x - lastPos.x, z - lastPos.z));
  }
  const lastPos = { x: 0, z: 0 };
  function rockslides(dt, t, s) {
    lastPos.x = s.pos.x; lastPos.z = s.pos.z;
    if (t - faceAt > 1) { faceAt = t; face = s.outdoors && !s.dead && !s.safe && !s.flying ? faceAbove(s.pos) : null; }
    if (face) {
      slideIn -= dt * (now.rain > 0.5 || now.thunder > 0.3 ? 4 : 1); // (rain loosens the rock)
      if (slideIn <= 0) {
        slideIn = waitFor(ROCKSLIDE.every);
        const seed = (Math.random() * 1e9) | 0;
        startSlide(face.x, face.z, seed);
        share({ k: 'haz', h: 'slide', x: Math.round(face.x), z: Math.round(face.z), s: seed });
        say('Rockslide! Get clear of the slope!', 'hurt');
      }
    }
    for (let i = rocks.length - 1; i >= 0; i--) {
      const r = rocks[i];
      if (r.wait > 0) { r.wait -= dt; continue; }
      r.age += dt;
      const gx = heightAt(r.x + 0.8, r.z) - heightAt(r.x - 0.8, r.z), gz = heightAt(r.x, r.z + 0.8) - heightAt(r.x, r.z - 0.8);
      r.vx += (-gx * 7 - r.vx * 0.3) * dt; r.vz += (-gz * 7 - r.vz * 0.3) * dt;
      const sp = Math.hypot(r.vx, r.vz);
      if (sp > 20) { r.vx *= 20 / sp; r.vz *= 20 / sp; }
      r.x += r.vx * dt; r.z += r.vz * dt;
      r.spin += sp * dt / r.r;
      r.rest = sp < 0.8 && r.age > 1.5 ? r.rest + dt : 0;
      if (r.rest > 4 || r.age > 22) { rocks.splice(i, 1); continue; }
      if (sp > 2.5 && s.outdoors && !s.dead && !s.flying && t - rockHitAt > 1.5 && Math.hypot(r.x - s.pos.x, r.z - s.pos.z) < r.r + 0.7 && Math.abs(heightAt(r.x, r.z) - s.pos.y) < 2.5) {
        rockHitAt = t;
        say('A boulder hits you!', 'hurt');
        hurt(ROCKSLIDE.share, 'a rockslide', 'rocks');
        toss(r.vx * 0.8, r.vz * 0.8, 3);
      }
    }
    let n = 0;
    for (const r of rocks) {
      if (r.wait > 0) continue;
      m4.compose(v.set(r.x, heightAt(r.x, r.z) + r.r * 0.7, r.z), q4.setFromAxisAngle(v2.set(r.vz, 0, -r.vx).lengthSq() > 1e-6 ? v2.normalize() : v2.set(1, 0, 0), r.spin), v3.setScalar(r.r));
      rockMesh.setMatrixAt(n++, m4);
    }
    if (n || rockMesh.count) { rockMesh.count = n; rockMesh.instanceMatrix.needsUpdate = true; }
  }
  const v2 = new THREE.Vector3(), v3 = new THREE.Vector3();

  // ---------- quicksand ----------
  const PATCHES = 24;
  const sandMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), PATCHES);
  sandMesh.count = 0;
  sandMesh.frustumCulled = false;
  sandMesh.receiveShadow = true;
  scene.add(sandMesh);
  const SAND = new THREE.Color('#a8905c'), BOG = new THREE.Color('#33361f');
  let patches = [], patchesAt = null, inSand = false, heaved = false;
  function quicksand(dt, s) {
    if (!patchesAt || Math.hypot(s.pos.x - patchesAt.x, s.pos.z - patchesAt.z) > 20) {
      patchesAt = { x: s.pos.x, z: s.pos.z };
      patches = quicksandNear(s.pos.x, s.pos.z).slice(0, PATCHES);
      patches.forEach((p, i) => {
        sandMesh.setMatrixAt(i, m4.compose(v.set(p.x, p.y + 0.05, p.z), q4.identity(), v3.set(p.r, 1, p.r)));
        sandMesh.setColorAt(i, p.bog ? BOG : SAND);
      });
      sandMesh.count = patches.length;
      sandMesh.instanceMatrix.needsUpdate = true;
      if (sandMesh.instanceColor) sandMesh.instanceColor.needsUpdate = true;
    }
    const p = s.outdoors && !s.flying && !s.dead && !s.helm ? patches.find((q) => Math.hypot(q.x - s.pos.x, q.z - s.pos.z) < q.r && Math.abs(s.pos.y - q.y) < 1.5) : null;
    if (p && !inSand) say(`${p.bog ? 'Sinking bog' : 'Quicksand'}! Don't run. Tap Jump again and again to heave yourself up, and walk out.`, 'hurt');
    if (p && !inSand) sound.squelch();
    inSand = !!p;
    if (p) {
      // you sink (faster if you thrash about); a tap of Jump heaves you up a little
      out.sunk = Math.min(1.15, out.sunk + dt * QUICKSAND.sink * (s.speed > 2 ? 1.7 : s.speed < 0.3 ? 0.4 : 1));
      if (s.jump && !heaved) { out.sunk = Math.max(0, out.sunk - 0.14); sound.squelch(); }
      heaved = s.jump;
      if (out.sunk >= QUICKSAND.deep) {
        sandT += dt;
        if (sandT >= 1) { sandT = 0; say('You are going under!', 'hurt'); hurt(QUICKSAND.share, p.bog ? 'the bog' : 'quicksand', 'drown'); }
      } else sandT = 0;
    } else out.sunk = Math.max(0, out.sunk - dt * QUICKSAND.out);
    out.stuck = out.sunk > 0.3;
    if (out.sunk > 0) out.pace *= 1 - 0.78 * Math.min(1, out.sunk);
  }
  let sandT = 0;

  // ---------- floods ----------
  const floodMat = new THREE.MeshStandardMaterial({ color: '#6a583a', roughness: 0.22, metalness: 0.05, transparent: true, opacity: 0, depthWrite: false });
  const flood = new THREE.Mesh(new THREE.PlaneGeometry(360, 360).rotateX(-Math.PI / 2), floodMat);
  flood.visible = false;
  flood.renderOrder = 2;
  scene.add(flood);
  let soak = 0, channel = null, channelAt = 0, channelSeen = -100, toldFlood = false, toldRising = false;
  // the low channel you are in, if any: a gorge or gully (ground that rises steeply on both sides)
  // or a river's banks. Gives the height of its bed and the way the water runs.
  function findChannel(pos) {
    const h0 = heightAt(pos.x, pos.z);
    if (h0 < 5 && riverDistance(pos.x, pos.z) < 90) {
      const nx = riverDistance(pos.x + 4, pos.z) - riverDistance(pos.x - 4, pos.z), nz = riverDistance(pos.x, pos.z + 4) - riverDistance(pos.x, pos.z - 4), n = Math.hypot(nx, nz) || 1;
      return { bed: 0, fx: -nz / n - (nx / n) * 0.3, fz: nx / n - (nz / n) * 0.3 }; // (downstream, and out into the stream)
    }
    let best = null;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI, dx = Math.cos(a), dz = Math.sin(a);
      const wall = Math.min(heightAt(pos.x + dx * 35, pos.z + dz * 35), heightAt(pos.x - dx * 35, pos.z - dz * 35)) - h0;
      if (wall > 5 && (!best || wall > best.wall)) best = { wall, dx, dz };
    }
    if (!best) return null;
    let bed = h0;
    for (let d = -30; d <= 30; d += 6) bed = Math.min(bed, heightAt(pos.x + best.dx * d, pos.z + best.dz * d));
    const down = heightAt(pos.x - best.dz * 40, pos.z + best.dx * 40) < heightAt(pos.x + best.dz * 40, pos.z - best.dx * 40) ? 1 : -1;
    return { bed, fx: -best.dz * down, fz: best.dx * down };
  }
  function floods(dt, t, s) {
    soak = Math.max(0, Math.min(1, soak + (now.rain >= FLOOD.from ? dt / FLOOD.after : -dt / 90)));
    const k = soak * soak * (3 - 2 * soak);
    out.water = -Infinity;
    if (k < 0.02 || !s.outdoors) { flood.visible = false; if (k < 0.02) { toldFlood = false; toldRising = false; } return; }
    if (t - channelAt > 0.3) {
      channelAt = t;
      const c = s.safe ? null : findChannel(s.pos);
      if (c) { channel = c; channelSeen = t; }
      else if (t - channelSeen > 8) channel = null;
    }
    if (!channel) { flood.visible = false; return; }
    const level = channel.bed + FLOOD.rise * k;
    flood.visible = true;
    flood.position.set(s.pos.x, flood.position.y + (level - flood.position.y) * (Math.abs(level - flood.position.y) > 6 ? 1 : Math.min(1, dt * 2)), s.pos.z);
    floodMat.opacity = Math.min(0.86, k * 2);
    if (t - channelSeen > 0.5) return; // (you climbed out: the water stays where it was)
    out.water = flood.position.y;
    if (!toldRising) { toldRising = true; say('🌊 The rain is filling the low ground. This place will flood: climb out!', 'hurt'); }
    const deep = flood.position.y - heightAt(s.pos.x, s.pos.z);
    if (deep > 0.3 && !s.flying && !s.dead) {
      if (!toldFlood) { toldFlood = true; say('The flood has you! Swim for the side and climb.', 'hurt'); }
      const pull = FLOOD.flow * k * Math.min(1, deep / 1.2);
      out.driftX += channel.fx * pull; out.driftZ += channel.fz * pull;
    }
  }

  // ---------- rain on the fires and the fields ----------
  let wetT = 0;
  // `fields`: { dry() -> the growing beds not yet watered, water(list) } (see crops.js); `campfires.rain(seconds)` (husbandry.js)
  function wet(dt, s, fields, campfires) {
    if (now.rain > RAIN_OUT && s.outdoors) campfires?.rain(dt * now.rain);
    wetT += dt;
    if (wetT < 20 || !fields) return;
    wetT = 0;
    const w = {};
    const rained = fields.dry().filter((b) => weatherAt(b.x, b.z, lastMs, w).rain > RAIN_OUT);
    if (rained.length) fields.water(rained);
  }

  // Call every frame. `s`: { pos, outdoors, safe (in a town), dead, flying, swimming, riding, helm,
  // speed, jump (the Jump key is down) }. Gives { pace, driftX, driftZ (metres a second the wind or
  // water carries you), sunk (0 to 1 into quicksand), stuck, water (the flood's surface) }.
  function tick(dt, t, ms, s, { fog, fields, campfires }) {
    out.pace = s.outdoors ? paceIn(now) : 1;
    out.driftX = 0; out.driftZ = 0;
    announce(dt);
    lightning(dt, ms, s);
    const roar = tornadoes(dt, t, ms, s, fog);
    chill(dt, s);
    windfall(dt, s);
    rockslides(dt, t, s);
    quicksand(dt, s);
    floods(dt, t, s);
    wet(dt, s, fields, campfires);
    sound.set({ rain: now.rain, wind: now.wind, dust: now.dust + now.snow * now.severe * 0.6, hail: now.snow * now.severe, twister: roar, muffled: !s.outdoors });
    lastMs = ms;
    return out;
  }

  // something a player near you set off (see `share` above)
  function fromOther(m, s) {
    if (![m.x, m.z].every(Number.isFinite) || Math.hypot(m.x - s.pos.x, m.z - s.pos.z) > 1500) return;
    if (m.h === 'bolt') land_bolt({ x: m.x, z: m.z }, s);
    else if (m.h === 'slide' && Number.isFinite(m.s)) { startSlide(m.x, m.z, m.s); if (Math.hypot(m.x - s.pos.x, m.z - s.pos.z) < 90) say('Rockslide! Get clear of the slope!', 'hurt'); }
  }

  return {
    tick, fromOther, out,
    get quicksand() { return patches; },
    debug: { startSlide, faceAbove, findChannel, soak: (v) => { soak = v; }, strikeSoon: () => { exposed = strikeAt; }, gale: () => { windfallIn = 0; }, get rocks() { return rocks.length; }, get falling() { return falling.length; } },
    dispose() {
      scene.remove(rockMesh, sandMesh, flood);
      rockMesh.geometry.dispose(); rockMesh.material.dispose(); sandMesh.geometry.dispose(); sandMesh.material.dispose(); flood.geometry.dispose(); floodMat.dispose();
    },
  };
}
