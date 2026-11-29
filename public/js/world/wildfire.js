// Wildfire: trees, bushes and cactus set alight by a dragon's (or wyvern's) fire breath. A burning
// tree flames for a while, then it is gone (burnt down), leaving a scorched patch for a minute.
// While it burns it may catch the trees close by, and they the trees by them, so a dry forest can
// go up, but the fire dies out after a few spreads (it never takes the whole land).
// Burnt trees are gone for this session, like a felled one (see land.breakThing); they are back
// the next time the world is loaded.
import * as THREE from 'three';
import { BREAKABLE } from './scenery.js';
import { GlowLight } from './lightpool.js';
import { RAIN_OUT } from '../data/weather.mjs';

const BURN_SECS = 9;     // how long a tree burns before it is gone
const SPREAD_EVERY = 2.2; // seconds between a burning tree's tries to catch its neighbours
const SPREAD_R = 6.5;    // metres: trees this close can catch
const SPREAD_CHANCE = 0.3;
const MAX_GEN = 3;       // a fire spreads at most this many trees away from where it was lit
const MAX_FIRES = 40;    // trees burning at once, at most
const SCORCH_SECS = 60;
// what burns (stone, ice and reeds in the water don't)
const BURNS = new Set(Object.keys(BREAKABLE).filter((k) => k !== 'reeds'));
// how tall it stands (scenery.js sets each tree's height to the tree as drawn)
const tallOf = (e) => e.height || 3;

// shared by every flame
const coneGeo = new THREE.ConeGeometry(1, 1, 7, 1, true).translate(0, 0.5, 0);
const outerMat = new THREE.MeshBasicMaterial({ color: '#ff5a10', transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const innerMat = new THREE.MeshBasicMaterial({ color: '#ffd060', transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const scorchGeo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
const scorchMat = new THREE.MeshBasicMaterial({ color: '#140c08', transparent: true, opacity: 0.7, depthWrite: false });

export function createWildfire({ scene, colliders, land }) {
  const fires = [];   // { e, group, flames, light, left, spreadT, gen }
  const scorches = []; // { mesh, left }

  const burnable = (e) => e && BURNS.has(e.kind) && !e.burning && e.mesh && e.index != null;
  function light(e, gen) {
    if (fires.length >= MAX_FIRES) return false;
    e.burning = true;
    const h = Math.max(1.2, tallOf(e) * 0.9), w = Math.max(0.5, (e.r || 0.4) * 2.2 + h * 0.12);
    const group = new THREE.Group();
    group.position.set(e.x, e.y ?? 0, e.z);
    const flames = [];
    const n = h > 3 ? 5 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, r = i ? w * 0.45 : 0;
      for (const [m, s] of [[outerMat, 1], [innerMat, 0.55]]) {
        const f = new THREE.Mesh(coneGeo, m);
        f.position.set(Math.cos(a) * r, i ? h * 0.25 : 0, Math.sin(a) * r);
        f.userData.base = { w: w * (i ? 0.55 : 1) * s, h: h * (i ? 0.7 : 1) * (s < 1 ? 0.8 : 1), ph: Math.random() * 6 };
        f.scale.set(0.01, 0.01, 0.01);
        f.castShadow = false;
        group.add(f);
        flames.push(f);
      }
    }
    const glow = new GlowLight('#ff7a20', 30, h * 5, 1.4);
    glow.position.y = h * 0.5;
    group.add(glow);
    scene.add(group);
    fires.push({ e, group, flames, light: glow, left: BURN_SECS + Math.random() * 3, spreadT: SPREAD_EVERY * (0.5 + Math.random()), gen, age: 0 });
    return true;
  }

  // Breath reaching (x, y, z): light what burns within r metres (and below the flames' height).
  // Gives how many caught.
  function ignite(x, y, z, r = 3) {
    let n = 0;
    for (const e of colliders.near(x, z, r + 2)) {
      if (!burnable(e)) continue;
      if (Math.hypot(e.x - x, e.z - z) - (e.r || 0) > r) continue;
      if (y > (e.y ?? 0) + tallOf(e) + r) continue;
      if (light(e, 0)) n++;
    }
    return n;
  }
  // is there something that burns at this point (a tree trunk or crown), for aiming breath at it
  function treeAt(x, y, z) {
    for (const e of colliders.near(x, z, 6)) {
      if (!BURNS.has(e.kind) || !e.mesh) continue;
      const base = e.y ?? 0, tall = tallOf(e);
      if (y < base - 0.5 || y > base + tall) continue;
      const spread = Math.max(e.r || 0.4, Math.min(tall * 0.3, (y - base) * 0.35)); // (the crown is wider than the trunk)
      if (Math.hypot(e.x - x, e.z - z) < spread + 0.6) return e;
    }
    return null;
  }

  // `rain` (0 to 1): hard enough, it stops the fire spreading and puts it out, and the tree lives
  function tick(dt, t, rain = 0) {
    const wet = rain > RAIN_OUT;
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i];
      f.age += dt;
      if (wet && (f.doused = (f.doused || 0) + dt * rain) > 4) {
        scene.remove(f.group);
        fires.splice(i, 1);
        f.e.burning = false;
        continue;
      }
      f.left -= dt;
      // the flames grow in the first seconds and die down at the end
      const k = Math.min(1, f.age / 1.5) * Math.min(1, f.left / 2) * (1 - (f.doused || 0) / 4);
      for (const fl of f.flames) {
        const b = fl.userData.base, flick = 1 + Math.sin(t * 13 + b.ph) * 0.12 + Math.sin(t * 29 + b.ph * 2) * 0.06;
        fl.scale.set(b.w * k * (2 - flick), b.h * k * flick, b.w * k * (2 - flick));
      }
      f.light.intensity = 30 * k + Math.sin(t * 31 + f.e.x) * 6 * k;
      f.spreadT -= dt;
      if (f.spreadT <= 0 && f.gen < MAX_GEN && f.left > 2 && !wet) {
        f.spreadT = SPREAD_EVERY;
        for (const e of colliders.near(f.e.x, f.e.z, SPREAD_R)) {
          if (burnable(e) && Math.hypot(e.x - f.e.x, e.z - f.e.z) < SPREAD_R && Math.random() < SPREAD_CHANCE) light(e, f.gen + 1);
        }
      }
      if (f.left <= 0) {
        // burnt down: the tree is gone, a black patch where it stood
        scene.remove(f.group);
        fires.splice(i, 1);
        if (f.e.mesh) land.breakThing(f.e);
        const s = new THREE.Mesh(scorchGeo, scorchMat.clone());
        const r = Math.max(1, (f.e.r || 0.5) * 3 + tallOf(f.e) * 0.15);
        s.scale.set(r, 1, r);
        s.position.set(f.e.x, (f.e.y ?? 0) + 0.06, f.e.z);
        scene.add(s);
        scorches.push({ mesh: s, left: SCORCH_SECS });
      }
    }
    for (let i = scorches.length - 1; i >= 0; i--) {
      const s = scorches[i];
      s.left -= dt;
      if (s.left < 10) s.mesh.material.opacity = 0.7 * Math.max(0, s.left / 10);
      if (s.left <= 0) { scene.remove(s.mesh); s.mesh.material.dispose(); scorches.splice(i, 1); }
    }
  }
  // burning near (x, z): for monsters and players standing in it
  const burningNear = (x, z, r = 1.5) => fires.some((f) => f.age > 1 && Math.hypot(f.e.x - x, f.e.z - z) < (f.e.r || 0.5) + r);

  return {
    ignite, treeAt, tick, burningNear,
    get count() { return fires.length; },
    clear() { for (const f of fires) scene.remove(f.group); fires.length = 0; for (const s of scorches) { scene.remove(s.mesh); s.mesh.material.dispose(); } scorches.length = 0; },
  };
}
