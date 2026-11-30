// A dungeon break on the march (data/rifts.mjs marchAt): for MARCH_MINUTES after a Gate breaks, its
// monsters march from the Gate to their town, and the town's soldiers come out to meet them.
//   - near the march (SEEN), the band is there, walking toward the town (their leash moves along
//     the road a little each second), and the town's soldiers stand in their way, in their city's
//     armour, and fight them
//   - every monster beaten on the march (by the soldiers or by you) is one fewer at the town: what
//     is left attacks it when the march is over (raids.js, `beatenBefore`)
//   - once the whole band is beaten, the soldiers march back to their town and are gone (HOME_MS);
//     a march already beaten sends no soldiers out at all
//   - the soldiers are solid: you bump into them like townsfolk (world.js pushOffFolk, `solid`)
// Like a monster attack, each game has its own band and soldiers; a player who never goes near sees
// only the news.
import * as THREE from 'three';
import { now as clockNow } from '../data/clock.mjs';
import { buildCharacter, animateCharacter } from '../characters/model.js';
import { joinCrowd, bakeCharacter } from '../characters/crowd.js';
import { wearGear } from '../characters/gear.js';
import { monsterHit } from './creatures.js';
import { RAIDERS } from '../data/raids.mjs';
import { RANK, BREAK_ID, SOLDIERS, marchAt, riftName } from '../data/rifts.mjs';
import { ITEMS } from '../data/items.mjs';
import { CITY_STYLES } from './city.js';

const SEEN = 600;        // the band and the soldiers are there while you are this close
const BAND_R = 22;       // how far round the middle of the march its monsters spread
const LOOK_EVERY = 0.5;  // seconds between a soldier's looks for a foe
const HOME_MS = 40000;   // a beaten march: the longest the soldiers are seen walking home before they are gone
const BODY_R = 0.36;     // how wide a soldier is to bump into
const tmp = new THREE.Vector3();

// a town soldier: its land's guard races and armour (city.js styles), its strength matched to the break
function soldierBody(place, i) {
  const S = CITY_STYLES[place.style] || CITY_STYLES.heart;
  const race = S.guards[i % S.guards.length];
  const body = buildCharacter({ race, form: 'humanoid', look: {} });
  wearGear(body, Object.fromEntries(Object.entries(S.gear).map(([k, id]) => [k, ITEMS[id]])));
  bakeCharacter(body);
  return joinCrowd(body);
}

export function createBreakMarch(scene, { creatures, groundAt, getPos, inWorld, say, floatText }) {
  const bands = new Map(); // gate id -> { g, mobs: [], soldiers: [] }
  const beaten = new Map(); // gate id -> { n: monsters beaten on the march, at } (kept until its attack is long over)
  let checkT = 0;

  function spawn(g, at) {
    const R = RANK[g.rank], band = RAIDERS[g.raiders] || RAIDERS.goblins;
    const left = R.out - (beaten.get(g.id)?.n || 0);
    const mobs = [];
    if (left <= 0) { bands.set(g.id, { g, mobs, soldiers: [], home: 0 }); return; } // (beaten already: the soldiers are back home)
    for (let i = 0; i < left; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * BAND_R;
      const leader = i === 0;
      const kind = leader ? band.leader : band.kinds[i % band.kinds.length];
      const level = Math.max(1, Math.round(g.level * (leader ? 1.15 : 0.85 + Math.random() * 0.25)));
      mobs.push(creatures.spawnAt(kind, level, at.x + Math.cos(a) * r, at.z + Math.sin(a) * r, {
        keep: true, angry: true, march: g.id, leader, boss: leader,
        title: leader ? `${riftName(g)} Warlord` : undefined, leash: { x: at.x, z: at.z, r: BAND_R },
      }));
    }
    // the soldiers: a line across the road, between the band and the town
    const n = SOLDIERS(g.townCity), lv = g.level;
    const soldiers = [];
    const ahead = 30, side = Math.cos(at.heading), fwd = Math.sin(at.heading); // (across the road)
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 2.2;
      const x = at.x + Math.sin(at.heading) * ahead + side * o, z = at.z + Math.cos(at.heading) * ahead - fwd * o;
      const body = soldierBody(at.town, i);
      const s = {
        body, ally: true, townSoldier: true, x, z, y: groundAt(x, z), heading: at.heading + Math.PI,
        level: lv, maxHp: Math.round((8 + lv * 3.5) * 2.2), atk: Math.round(7 + lv * 0.75), def: 1 + lv, speed: 3.4,
        radius: 0.5, height: body.userData.height, target: null, lookT: Math.random() * LOOK_EVERY, swing: 0,
      };
      s.hp = s.maxHp;
      body.position.set(s.x, s.y, s.z);
      body.rotation.y = s.heading;
      scene.add(body);
      soldiers.push(s);
    }
    bands.set(g.id, { g, mobs, soldiers, home: 0 });
  }
  function drop(id) {
    const b = bands.get(id);
    if (!b) return;
    creatures.removeWhere((m) => m.march === id && !m.dead);
    for (const s of b.soldiers) { scene.remove(s.body); s.gone = true; }
    bands.delete(id);
  }

  // `marching`: the Gates whose breaks are on the march now (world/rifts.js marching())
  function tick(dt, t, marching) {
    const now = clockNow(), me = getPos(), here = inWorld();
    if ((checkT -= dt) <= 0) {
      checkT = 1;
      for (const g of marching) {
        const at = marchAt(g, now);
        if (!at) continue;
        const near = here && Math.hypot(me.x - at.x, me.z - at.z) < SEEN;
        const b = bands.get(g.id);
        if (near && !b) spawn(g, at);
        else if (!near && b && Math.hypot(me.x - at.x, me.z - at.z) > SEEN + 200) drop(g.id);
        // the band walks on: its leash follows the march
        if (b) for (const m of b.mobs) if (m.leash && !m.dead) { m.leash.x = at.x; m.leash.z = at.z; }
      }
      for (const id of [...bands.keys()]) if (!marching.some((g) => g.id === id) || !here) drop(id);
      for (const [id, k] of [...beaten]) if (now - k.at > 3 * 3600 * 1000) beaten.delete(id);
    }
    for (const b of bands.values()) {
      // the ones beaten (by anyone): one fewer at the town
      for (const m of b.mobs) {
        if (!m.dead || m.counted) continue;
        m.counted = true;
        const k = beaten.get(b.g.id) || { n: 0 };
        beaten.set(b.g.id, { n: k.n + 1, at: now });
        const left = RANK[b.g.rank].out - k.n - 1;
        if (left <= 0) {
          say(`The march on ${b.g.townName} is broken! Every monster from the ${riftName(b.g)} is beaten. The town is safe`, 'exp');
          if (b.soldiers.some((s) => !s.gone && !s.fall)) say(`The soldiers of ${b.g.townName} march back home`, 'note');
        } else if (m.leader) say(`The warlord of the march falls! ${left} of its monsters are left`, 'exp');
      }
      if (!b.home && b.soldiers.length && !b.mobs.some(alive)) b.home = now; // (every monster here is beaten: they go home)
      fight(b, dt, t, now, me);
    }
  }

  // the soldiers go for the nearest monster of the band (or whatever has turned on them)
  const alive = (m) => m && !m.dead && m.hp > 0;
  function fight(b, dt, t, now, me) {
    const town = b.home && b.g.town && marchAt(b.g, now)?.town;
    for (const s of b.soldiers) {
      if (s.gone) continue;
      if (s.fall) {
        s.fall += dt;
        s.body.rotation.x = Math.min(Math.PI / 2, s.fall * 3);
        if (s.fall > 3) { scene.remove(s.body); s.gone = true; }
        continue;
      }
      s.swing = Math.max(0, s.swing - dt);
      if ((s.lookT -= dt) <= 0) {
        s.lookT = LOOK_EVERY;
        if (!alive(s.target)) {
          let best = null, bd = 1e9;
          for (const m of b.mobs) { if (!alive(m)) continue; const d = Math.hypot(m.x - s.x, m.z - s.z) + (m.vs === s ? -20 : 0); if (d < bd) { bd = d; best = m; } }
          s.target = best;
        }
      }
      const foe = alive(s.target) ? s.target : null;
      let speed = 0;
      if (b.home) {
        // the march is beaten: walk back toward the town, and gone after a while (or once out of sight)
        const k = (now - b.home) / HOME_MS;
        if (k >= 1 || !town || Math.hypot(s.x - me.x, s.z - me.z) > 90) { scene.remove(s.body); s.gone = true; continue; }
        const dx = town.x - s.x, dz = town.z - s.z, d = Math.hypot(dx, dz) || 1;
        s.heading = Math.atan2(dx, dz);
        speed = Math.min(2.2, d);
        s.x += (dx / d) * speed * dt; s.z += (dz / d) * speed * dt;
      } else if (foe) {
        const dx = foe.x - s.x, dz = foe.z - s.z, d = Math.hypot(dx, dz), reach = foe.radius + s.radius + 0.6;
        s.heading = Math.atan2(dx, dz);
        if (d > reach) {
          speed = Math.min(s.speed, d * 3);
          s.x += (dx / d) * speed * dt; s.z += (dz / d) * speed * dt;
        } else if (!s.swing) {
          s.swing = 1.3;
          const dmg = Math.max(1, Math.round(s.atk * (0.85 + Math.random() * 0.3) - (foe.def || 0) * 0.3));
          foe.vs = s; // (it turns on the soldier that struck it)
          creatures.hit(foe, dmg, 'slash');
          floatText(`${dmg}`, tmp.set(foe.x, foe.y + foe.height + 0.2, foe.z), 'dmg');
        }
      }
      s.y = groundAt(s.x, s.z);
      const lunge = s.swing > 1 ? Math.sin(((1.3 - s.swing) / 0.3) * Math.PI) * 0.4 : 0;
      s.body.position.set(s.x + Math.sin(s.heading) * lunge, s.y, s.z + Math.cos(s.heading) * lunge);
      s.body.rotation.y = s.heading;
      animateCharacter(s.body, t, speed / 1.6);
    }
  }

  // a monster's blow lands on a town soldier (creatures.js onHitAlly, through world.js)
  function hurt(s, m) {
    if (s.gone || s.fall) return;
    const dmg = monsterHit(m.atk, m.level, s.def, s.level);
    s.hp -= dmg;
    floatText(`-${dmg}`, tmp.set(s.x, s.y + s.height, s.z), 'hurt');
    if (s.hp <= 0) { s.fall = s.fade = 0.001; if (m.vs === s) m.vs = null; } // (fade: creatures.js stops going for it)
  }

  // keep a body of radius r at p out of the soldiers (`off(x, z, r)`: world.js pushOffFolk's push)
  function solid(p, off) {
    for (const b of bands.values()) for (const s of b.soldiers) {
      if (s.gone || s.fall || Math.abs(s.x - p.x) > 2 || Math.abs(s.z - p.z) > 2) continue;
      off(s.x, s.z, BODY_R);
    }
  }

  return {
    tick, hurt, solid,
    // how many of a break's monsters were beaten on its march (for raids.js, when they reach the town)
    beatenBefore: (raidId) => beaten.get(Number(raidId) - BREAK_ID)?.n || 0,
    // every monster of this Gate's march is beaten (its mark leaves the map and minimap: world.js marchingRifts)
    broken: (g) => (beaten.get(g.id)?.n || 0) >= RANK[g.rank].out,
    dispose() { for (const id of [...bands.keys()]) drop(id); },
  };
}
