// World bosses (rules in data/worldbosses.mjs), as each player's game shows them:
//   - everywhere: a banner when one rises, when its seal breaks, and when it falls or flees
//   - close to its lair (SEEN_R): the boss itself. Asleep, it stands in a ring of light and a small
//     card says how many fighters stand at the seal; awake, it fights. Its health is the server's,
//     shared by everyone: your blows are added up and sent every second or so, and it only falls
//     when the server says so. It changes phase as it weakens (stronger, faster, calls followers,
//     brings its fists down round itself), and is enraged once its rage timer runs out.
//   - once it falls, your share of the reward (by how much of it you took) is fetched and given
import * as THREE from 'three';
import { WORLD_BOSSES, PHASES, RAGE, MIN_FIGHTERS, SEAL_R, SEEN_R, SLAM_R, SLAM_WARN, newsText } from '../data/worldbosses.mjs';
import { surfaceAt } from '../data/world-layout.mjs';
import { now as serverNow } from '../data/clock.mjs';
import * as api from '../api.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const SEND_EVERY = 1.2; // seconds between sending your blows
const clockText = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// how far and which way a spot is from you ("6.2 km north-east")
function whereFrom(me, x, z) {
  const d = Math.hypot(x - me.x, z - me.z);
  if (d < 600) return 'close by';
  const dirs = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
  const a = Math.atan2(x - me.x, -(z - me.z)); // (north is -z, east +x: the map is north-up)
  return `${d < 100000 ? (d / 1000).toFixed(1) : Math.round(d / 1000)} km ${dirs[(Math.round(a / (Math.PI / 4)) + 8) % 8]}`;
}

// `hitMe(m)` its slam lands on you; `myLevel()`; `isAdmin()` (the game's owner and admins can break a
// seal at once); `onReward(r, boss)` gives you your share
export function createWorldBosses({ scene, creatures, getPos, inWorld, say, hitMe, myLevel, isAdmin, onReward }) {
  const views = new Map();  // id -> what the server last said
  const locals = new Map(); // id -> this game's copy { m, base, pending, inFlight, phase, rage, adds, slamT, slamAt, told }
  const claiming = new Set();
  let first = true;

  // the banner across the top (the same look as a monster attack's, in gold)
  const banner = document.createElement('div');
  banner.className = 'raid-banner wb-banner';
  banner.hidden = true;
  banner.innerHTML = '<b>☠</b><span></span><button type="button" aria-label="Close">×</button>';
  document.body.append(banner);
  let bannerTimer = 0;
  banner.querySelector('button').addEventListener('click', () => { banner.hidden = true; });
  function announce(text, secs = 14) {
    banner.querySelector('span').textContent = text;
    banner.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => { banner.hidden = true; }, secs * 1000);
  }

  // the card by a sleeping boss's seal: how many stand there (and, for the game's owner, a button
  // that breaks the seal now)
  const card = document.createElement('div');
  card.className = 'wb-seal';
  card.hidden = true;
  document.body.append(card);
  let cardText = '';
  card.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-wb-wake]');
    if (!b) return;
    b.disabled = true;
    try { const r = await api.bossAdmin(b.dataset.wbWake, 'wake'); if (r?.worldBosses) set(r.worldBosses); } catch (err) { say(err.message, 'hurt'); }
    b.disabled = false;
  });
  function showCard(html) {
    if (html === cardText) return;
    cardText = html;
    card.hidden = !html;
    card.innerHTML = html;
  }

  // a ring of light round a sleeping boss (its seal), and the red disc of a coming slam
  const sealRing = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 64), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  const slamDisc = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
  for (const g of [sealRing, slamDisc]) { g.rotation.x = -Math.PI / 2; g.renderOrder = 2; g.visible = false; scene.add(g); }

  // ---------- the server's word ----------
  const whatChanged = (was, v) => {
    if (!was) return null;
    if (was.gen !== v.gen && v.state === 'sleeping') return 'risen';
    if (was.state === v.state) return null;
    return v.state === 'sleeping' ? 'risen' : v.state === 'awake' ? 'woke' : v.state;
  };
  function take(v) {
    if (!WORLD_BOSSES[v?.id]) return;
    const was = views.get(v.id);
    views.set(v.id, v);
    // (the first list after loading only tells of what has just happened)
    const fresh = !was && first && serverNow() - v.since < 60000;
    const what = whatChanged(was, v) || (fresh && v.state !== 'sleeping' ? (v.state === 'awake' ? 'woke' : v.state) : null);
    if (what) {
      const far = what === 'risen' || what === 'woke' ? ` (${whereFrom(getPos(), v.x, v.z)})` : '';
      announce(newsText(v, what) + far, what === 'slain' ? 18 : 14);
    }
    if (v.reward && !claiming.has(v.id)) giveReward(v);
  }
  function set(list = []) {
    for (const v of list) take(v);
    first = false;
  }
  async function giveReward(v) {
    claiming.add(v.id);
    try {
      const r = await api.bossClaim(v.id);
      if (r?.reward) onReward(r.reward, WORLD_BOSSES[v.id]);
    } catch { /* taken already (on another device) */ }
    setTimeout(() => claiming.delete(v.id), 10000);
  }

  // ---------- this game's copy of a boss ----------
  function spawn(v) {
    const b = WORLD_BOSSES[v.id];
    const m = creatures.spawnAt(b.kind, b.level, v.x, v.z, { keep: true, boss: true, title: b.name, leash: { x: v.x, z: v.z, r: 45 }, noHit: true, angry: false, spared: true });
    if (!m) return null;
    m.body.scale.multiplyScalar(b.size); m.height *= b.size; m.radius *= b.size;
    const L = { id: v.id, m, base: { atk: m.atk, speed: m.speed }, pending: 0, inFlight: 0, sendT: SEND_EVERY, phase: -1, rage: false, adds: [], slamT: 6, slamAt: -1, told: '' };
    m.wb = { blow: (d) => { L.pending += d; } };
    m.shielded = () => serverNow() < (views.get(v.id)?.shieldUntil || 0);
    locals.set(v.id, L);
    return L;
  }
  function clearAdds(L) {
    if (L.adds.length) creatures.removeWhere((q) => L.adds.includes(q) && !q.dead);
    L.adds = [];
  }
  function drop(id, how = 'gone') {
    const L = locals.get(id);
    if (!L) return;
    clearAdds(L);
    if (how === 'slain') creatures.slay(L.m, 'slash');
    else creatures.removeWhere((q) => q === L.m);
    locals.delete(id);
  }
  // it calls its followers round itself (they are yours alone, like any monster of the wilds)
  function callAdds(L, n) {
    const b = WORLD_BOSSES[L.id];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = L.m.x + Math.cos(a) * 12, z = L.m.z + Math.sin(a) * 12;
      const q = creatures.spawnAt(b.adds[i % b.adds.length], Math.max(1, Math.round(b.level * 0.7)), x, z, { keep: true, angry: true, leash: { x: L.m.x, z: L.m.z, r: 60 } });
      if (q) L.adds.push(q);
    }
  }

  function step(L, v, dt, me, t) {
    const m = L.m, b = WORLD_BOSSES[v.id];
    const d = Math.hypot(me.x - m.x, me.z - m.z);
    if (v.state === 'sleeping') {
      m.noHit = true; m.wbAsleep = true; m.angry = false; m.spared = true; m.speed = 0; m.hp = m.maxHp;
      if (L.drawn !== 1) { L.drawn = 1; m.tag.draw(1); }
      sealRing.visible = true;
      const r = 6 * b.size;
      sealRing.scale.set(r, r, r);
      sealRing.position.set(m.x, surfaceAt(m.x, m.z) + 0.15, m.z);
      sealRing.material.opacity = 0.4 + 0.2 * Math.sin(t * 2);
      if (d < SEAL_R * 1.4) {
        const weak = myLevel() < b.minLevel;
        showCard(`<b>☠ ${esc(b.name)}</b> · Lv ${b.level}<br>The seal holds: <b>${Math.min(v.waiting, MIN_FIGHTERS)} of ${MIN_FIGHTERS}</b> fighters stand before it (level ${b.minLevel}+, within ${SEAL_R} m).${weak ? `<br><i>You are too weak to fight it yet.</i>` : ''}${isAdmin() ? `<br><button type="button" data-wb-wake="${esc(v.id)}">Break the seal now (owner)</button>` : ''}`);
      }
      m.wbNote = '';
      return;
    }
    // awake: its health is the server's, less your blows not counted there yet
    const weak = myLevel() < b.minLevel;
    m.wbAsleep = false;
    m.noHit = weak || !!L.full;
    m.angry = true; m.spared = false; m.hurtBy = true; m.hunting = true;
    m.maxHp = v.maxHp;
    m.hp = Math.max(1, v.hp - L.pending - L.inFlight);
    const frac = Math.round((m.hp / m.maxHp) * 200) / 200; // (its name tag is only redrawn when the health shown changes)
    if (frac !== L.drawn) { L.drawn = frac; m.tag.draw(frac); }
    if (weak && L.told !== 'weak' && d < 80) { L.told = 'weak'; say(`You are too weak to hurt ${b.name}: it takes level ${b.minLevel} or more`, 'hurt'); }
    const ph = PHASES[v.phase] || PHASES[0];
    const sNow = serverNow(), rage = sNow >= v.rageAt;
    if (v.phase !== L.phase) {
      if (L.phase >= 0 && d < SEEN_R) { say(`${b.name} ${ph.text || 'awakens!'} (Phase ${v.phase + 1}: ${ph.name})`, 'hurt'); }
      if (L.phase < v.phase && ph.adds) { clearAdds(L); callAdds(L, ph.adds); }
      L.phase = v.phase;
    }
    if (rage && !L.rage && d < SEEN_R) say(`${b.name} is ENRAGED! Beat it before it breaks free`, 'hurt');
    L.rage = rage;
    const k = rage ? RAGE : ph;
    m.atk = Math.round(L.base.atk * k.atk);
    m.speed = L.base.speed * k.speed;
    // the slam: a warning, a red disc round it, then a heavy blow to anyone still inside
    const every = rage ? RAGE.slam : ph.slam;
    const R = SLAM_R * Math.max(1, b.size * 0.7);
    if (L.slamAt >= 0) {
      L.slamAt -= dt;
      slamDisc.visible = true;
      slamDisc.scale.set(R, R, R);
      slamDisc.position.set(m.x, surfaceAt(m.x, m.z) + 0.12, m.z);
      slamDisc.material.opacity = 0.2 + 0.35 * (1 - Math.max(0, L.slamAt) / SLAM_WARN);
      if (L.slamAt < 0) {
        slamDisc.visible = false;
        if (!m.dead && Math.hypot(me.x - m.x, me.z - m.z) < R + 0.5) hitMe(m, 'slam');
      }
    } else if (every && d < 60 && !m.dead) {
      L.slamT -= dt;
      if (L.slamT <= 0) { L.slamT = every; L.slamAt = SLAM_WARN; say(`⚠ ${b.name} raises its fists: get away from it!`, 'hurt'); }
    }
    // what the boss bar says under its name
    const shielded = sNow < v.shieldUntil;
    m.wbNote = shielded ? 'Shielded: it calls its followers!' : rage ? `ENRAGED · breaks free in ${clockText(v.endsAt - sNow)}` : `Phase ${v.phase + 1}: ${ph.name} · rage in ${clockText(v.rageAt - sNow)} · ${v.fighters} fighter${v.fighters === 1 ? "" : "s"}`;
    // your blows go to the server every second or so
    L.sendT -= dt;
    if (L.pending >= 1 && L.sendT <= 0 && !L.inFlight) {
      L.sendT = SEND_EVERY;
      const dmg = Math.floor(L.pending);
      L.pending -= dmg; L.inFlight = dmg;
      api.bossStrike(v.id, dmg).then((r) => {
        L.inFlight = 0;
        if (r?.boss) take(r.boss);
      }, (err) => {
        L.inFlight = 0;
        if (/fighters are already/.test(err.message)) L.full = true;
        if (L.told !== err.message) { L.told = err.message; say(err.message, 'hurt'); }
      });
    }
  }

  // every frame (a few bosses at most: cheap)
  function tick(dt, t) {
    const me = getPos(), out = !inWorld();
    let atSeal = false, seal = false, slam = false;
    for (const v of views.values()) {
      const near = !out && Math.hypot(me.x - v.x, me.z - v.z) < SEEN_R;
      let L = locals.get(v.id);
      if (L && (v.state === 'slain' || v.state === 'fled')) { drop(v.id, v.state === 'slain' ? 'slain' : 'gone'); if (v.state === 'fled' && near) say(`${WORLD_BOSSES[v.id].name} breaks free and is gone!`, 'hurt'); continue; }
      if (!near || (v.state !== 'sleeping' && v.state !== 'awake')) { if (L) drop(v.id); continue; }
      if (!L) L = spawn(v);
      if (!L) continue;
      if (L.m.dead) { locals.delete(v.id); continue; }
      step(L, v, dt, me, t);
      if (v.state === 'sleeping') { seal = true; if (Math.hypot(me.x - v.x, me.z - v.z) < SEAL_R * 1.4) atSeal = true; }
      if (L.slamAt >= 0) slam = true;
    }
    if (!atSeal) showCard('');
    if (!seal) sealRing.visible = false;
    if (!slam) slamDisc.visible = false;
  }

  return {
    set, tick,
    // the live connection's news (a boss rose, woke, fell or fled): at once, not at the next chat check
    news: (v) => take(v),
    debugList: () => [...views.values()].map((v) => ({ id: v.id, state: v.state, hp: v.hp, maxHp: v.maxHp, phase: v.phase, x: v.x, z: v.z, here: !!locals.get(v.id), pending: locals.get(v.id)?.pending || 0 })),
    dispose() {
      for (const id of [...locals.keys()]) drop(id);
      banner.remove(); card.remove();
      for (const g of [sealRing, slamDisc]) { scene.remove(g); g.geometry.dispose(); g.material.dispose(); }
    },
  };
}
