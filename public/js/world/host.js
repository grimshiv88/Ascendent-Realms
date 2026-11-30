// The Soulbinder's host in the world (rules in data/host.mjs): the soldiers that stand beside you.
// Each is the monster it was, built the same way as its wild kin, but pale and lit from inside with
// a soul-fire glow, so it is plain at a glance whose side it is on. They walk in ranks behind you,
// go for what attacks you, and their foes turn on them (creatures.js: a foe's `vs`).
//
// Kept light: no name plates, one shared glowing copy of each material, bodies drawn and shadowed
// by distance like any monster (crowd.js), a new target looked for only a few times a second, and
// no more soldiers out at once than fieldCap allows.
import * as THREE from 'three';
import { buildCharacter, animateCharacter } from '../characters/model.js';
import { joinCrowd, bakeCharacter } from '../characters/crowd.js';
import { KINDS, monsterHit } from './creatures.js';
import { APPEARANCE } from '../data/game-data.mjs';
import { natureOf, tint } from '../data/pets.mjs';
import { soldierStats, fieldCap, REST_SECS, KILLS_PER_LEVEL } from '../data/host.mjs';

const SOUL = new THREE.Color('#bfe9e2'), FIRE = new THREE.Color('#27d3b9');
const FIGHT_REACH = 25;   // how far from you a soldier goes after a foe
const LOOK_EVERY = 0.4;   // seconds between looks for a foe
const FAR = 60;           // further than this from you, it steps out of the lantern beside you again

// one glowing copy of each material, shared by every soldier
const soulMats = new Map();
function soulMat(m) {
  let s = soulMats.get(m);
  if (s) return s;
  s = m.clone();
  s.onBeforeCompile = m.onBeforeCompile; // (the skin's own lighting, which clone() leaves out)
  if (m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) s.customProgramCacheKey = m.customProgramCacheKey;
  if (s.color) s.color.lerp(SOUL, 0.5);
  if (s.emissive) { s.emissive.copy(FIRE); s.emissiveIntensity = Math.max(0.32, m.emissiveIntensity || 0); }
  soulMats.set(m, s);
  return s;
}

// `groundAt(x, z)`: where feet rest; `step(o, nx, nz)`: move o there, kept out of walls;
// `player()`: { x, z, heading, foe } (foe: what attacks you or what you struck lately);
// `onBlow(foe, dmg, s)`: a soldier's blow lands (world.js counts the kill);
// `onFell(s)`: a soldier was beaten; `floatText(text, at, kind)`
export function createHost(scene, { groundAt, step, player, onBlow, onFell, floatText }) {
  const out = new Map(); // soul id -> soldier
  const tmp = new THREE.Vector3();

  function build(soul) {
    const kind = KINDS[soul.kind];
    if (!kind?.body) return null;
    const n = natureOf(soul.seed);
    const look = { ...(kind.body.look || {}), size: (kind.body.size || 1) * n.size };
    if (n.shade || n.tone) look.skin = tint(look.skin || APPEARANCE[kind.body.race].skin[0], n);
    const body = buildCharacter({ race: kind.body.race, form: kind.body.form, stage: soul.stage ?? kind.body.stage ?? 0, look });
    bakeCharacter(body);
    body.traverse((o) => { if (o.isMesh && !Array.isArray(o.material)) o.material = soulMat(o.material); });
    joinCrowd(body);
    const st = soldierStats(soul), p = player();
    const s = {
      soul, body, ally: true, x: p.x - Math.sin(p.heading) * 2, z: p.z - Math.cos(p.heading) * 2, y: 0, heading: p.heading,
      hp: st.maxHp, ...st, speed: kind.speed * n.spd * 1.15, height: body.userData.height, radius: Math.max(0.4, body.userData.height * 0.3),
      target: null, lookT: Math.random() * LOOK_EVERY, swing: 0, calm: 0, fade: 0, hold: null,
    };
    s.y = groundAt(s.x, s.z);
    body.position.set(s.x, s.y, s.z);
    scene.add(body);
    floatText('Rises!', tmp.set(s.x, s.y + s.height + 0.4, s.z), 'exp');
    return s;
  }
  function drop(s) {
    scene.remove(s.body);
    s.gone = true;
    out.delete(s.soul.id);
  }

  // Bring the bodies in line with the host: the souls called out and rested stand, up to fieldCap
  // of them; the rest are put away. (Called when the host changes, and every few seconds.)
  function sync(host, level, now = Date.now()) {
    const want = new Set(host.souls.filter((q) => q.out && !(q.rest > now)).slice(0, fieldCap(level)).map((q) => q.id));
    for (const s of [...out.values()]) if (!want.has(s.soul.id) && !s.fade) drop(s);
    for (const q of host.souls) if (want.has(q.id) && !out.has(q.id)) { const s = build(q); if (s) out.set(q.id, s); }
    for (const s of out.values()) s.soul = host.souls.find((q) => q.id === s.soul.id) || s.soul;
  }

  // where soldier i of n walks: in ranks of four behind you
  function slot(i, p) {
    const row = Math.floor(i / 4), col = (i % 4) - 1.5;
    const back = 2.6 + row * 1.7, side = col * 1.5;
    return { x: p.x - Math.sin(p.heading) * back + Math.cos(p.heading) * side, z: p.z - Math.cos(p.heading) * back - Math.sin(p.heading) * side };
  }
  const alive = (m) => m && !m.dead && m.hp > 0 && !m.practice && !m.duel && !m.pvp && !m.noHit;
  function lookFor(s, order, p, foes) {
    if (alive(s.target) && Math.hypot(s.target.x - p.x, s.target.z - p.z) < FIGHT_REACH && (order === 'fight' || s.target.vs === s)) return s.target;
    // whatever has turned on this soldier, first
    let best = null, bd = 1e9;
    for (const m of foes) {
      if (!alive(m) || m.vs !== s) continue;
      const d = Math.hypot(m.x - s.x, m.z - s.z);
      if (d < bd) { bd = d; best = m; }
    }
    if (best || order !== 'fight') return order === 'stay' && best && bd > 6 ? null : best;
    if (alive(p.foe) && Math.hypot(p.foe.x - p.x, p.foe.z - p.z) < FIGHT_REACH) return p.foe;
    // else anything hunting you close by
    for (const m of foes) {
      if (!alive(m) || m.farm || m.kind.royal || !(m.state === 'chase' || m.hurtBy) || (m.kind.animal && !m.kind.aggressive)) continue;
      const d = Math.hypot(m.x - p.x, m.z - p.z);
      if (d < 14 && d < bd) { bd = d; best = m; }
    }
    return best;
  }

  function update(dt, t, order, foes, hidden) {
    if (!out.size) return;
    const p = player();
    let i = 0;
    for (const s of [...out.values()]) {
      s.body.visible = !hidden;
      if (s.fade) {
        // a beaten soldier's core goes back into the lantern: it sinks and shrinks away
        s.fade += dt;
        s.body.scale.setScalar(Math.max(0.01, 1 - s.fade / 0.8));
        s.body.position.y = s.y - s.fade * 0.6;
        if (s.fade > 0.8) drop(s);
        continue;
      }
      if (hidden) continue;
      const k = i++;
      s.swing = Math.max(0, s.swing - dt);
      if ((s.lookT -= dt) <= 0) { s.lookT = LOOK_EVERY; s.target = lookFor(s, order, p, foes); }
      const foe = alive(s.target) ? s.target : null;
      if (order === 'stay' && !s.hold) s.hold = { x: s.x, z: s.z };
      if (order !== 'stay') s.hold = null;
      let tx, tz, reach;
      if (foe) { tx = foe.x; tz = foe.z; reach = foe.radius + s.radius + 0.5; }
      else if (s.hold) { tx = s.hold.x; tz = s.hold.z; reach = 0.4; }
      else { const at = slot(k, p); tx = at.x; tz = at.z; reach = 0.5; }
      const dx = tx - s.x, dz = tz - s.z, d = Math.hypot(dx, dz);
      let speed = 0;
      if (!s.hold && Math.hypot(p.x - s.x, p.z - s.z) > FAR) { s.x = tx; s.z = tz; }
      else if (d > reach) {
        speed = Math.min(s.speed * (foe ? 1.3 : d > 6 ? 1.6 : 1), d * 3);
        step(s, s.x + (dx / d) * speed * dt, s.z + (dz / d) * speed * dt);
        s.heading = Math.atan2(dx, dz);
      } else if (foe) {
        s.heading = Math.atan2(dx, dz);
        if (!s.swing) {
          s.swing = 1.4;
          const dmg = Math.max(1, Math.round(s.atk * (0.85 + Math.random() * 0.3) - (foe.def || 0) * 0.3));
          if (!foe.dead && foe.hp > 0) foe.vs = s; // (it turns on the soldier that struck it)
          onBlow(foe, dmg, s);
          if (foe.dead || foe.hp <= 0) kill(s);
        }
      } else if (!s.hold) s.heading = p.heading;
      // out of a fight its wounds close by themselves
      if (foe) s.calm = 0; else if ((s.calm += dt) > 4 && s.hp < s.maxHp) s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.03 * dt);
      s.y = groundAt(s.x, s.z);
      const lunge = s.swing > 1.1 ? Math.sin(((1.4 - s.swing) / 0.3) * Math.PI) * 0.4 : 0;
      s.body.position.set(s.x + Math.sin(s.heading) * lunge, s.y, s.z + Math.cos(s.heading) * lunge);
      s.body.rotation.y = s.heading;
      animateCharacter(s.body, t, speed / 1.6);
    }
  }
  // a foe it finished: every KILLS_PER_LEVEL of them it grows a level (up to yours)
  let capLevel = 1;
  function kill(s) {
    s.soul.kills = (s.soul.kills || 0) + 1;
    if (s.soul.kills % KILLS_PER_LEVEL || s.soul.level >= capLevel) return;
    s.soul.level++;
    Object.assign(s, soldierStats(s.soul));
    floatText(`Level ${s.soul.level}!`, tmp.set(s.x, s.y + s.height + 0.6, s.z), 'crit');
  }
  // a foe's blow lands on soldier `s` (creatures.js, through world.js)
  function hurt(s, m) {
    if (s.gone || s.fade) return;
    const dmg = monsterHit(m.atk, m.level, s.def, s.soul.level);
    s.hp -= dmg;
    s.calm = 0;
    floatText(`-${dmg}`, tmp.set(s.x, s.y + s.height, s.z), 'hurt');
    if (s.hp > 0) return;
    s.soul.rest = Date.now() + REST_SECS * 1000;
    s.fade = 0.001;
    onFell(s);
  }

  return {
    sync, update, hurt,
    setLevel(lv) { capLevel = lv; },
    // the soldiers standing now (for the Host window and for foes to see)
    get list() { return [...out.values()].filter((s) => !s.fade); },
    shown: (id) => { const s = out.get(id); return s && !s.fade ? s : null; },
    // a soldier set free or put away at once
    remove(id) { const s = out.get(id); if (s) drop(s); },
    clear() { for (const s of [...out.values()]) drop(s); },
  };
}
