// The Gates (see data/rifts.mjs) as each player's game shows them:
//   - everywhere: a notice when a Gate opens anywhere in the realm, when one breaks, and when
//     someone closes one (the whole realm hears it, as every game knows the same Gates)
//   - close by (RIFT_NEAR): the Gate itself, a tall oval of swirling light in a ring of dark crystal,
//     with a column of light up into the sky to find it by
//   - walk into it and you are in its dungeon (world.js openDepths), unless a guild has bought it
//     and you are not one of its members
// Who closed which Gate comes from the server with the chat's check (set); until the first answer,
// no Gate can be entered and no break is told of (it may have been closed already).
import * as THREE from 'three';
import { now as clockNow } from '../data/clock.mjs';
import { GlowLight } from './lightpool.js';
import { riftsAround, riftOpen, marchAt, riftName, fromYou, openText, breakText, closedText, boughtText, mayEnter, timeLeft, RANK, RIFT_NEAR, RIFT_ENTER } from '../data/rifts.mjs';
import { heightAt } from '../data/world-layout.mjs';

const H = 8, W = 5; // the oval's height and width (metres)
const NEWS_MS = 3 * 60 * 1000; // an opening or a break this fresh is told of when your game hears of it

function swirlTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, 'rgba(10,0,20,1)'); grad.addColorStop(0.45, 'rgba(255,255,255,0.85)'); grad.addColorStop(0.8, 'rgba(255,255,255,0.35)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'rgba(20,0,40,0.6)'; g.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    for (let a = 0; a < 6; a += 0.1) { const r = a * 9; const x = 64 + Math.cos(a + i * Math.PI * 0.4) * r, y = 64 + Math.sin(a + i * Math.PI * 0.4) * r; a ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.center.set(0.5, 0.5);
  return t;
}

// shared by every Gate: the shapes once, the stuff once for each rank
const geo = {};
const mats = new Map();
let swirl = null;
function rankMats(rank) {
  if (mats.has(rank)) return mats.get(rank);
  const colour = new THREE.Color(RANK[rank].colour);
  swirl ||= swirlTexture();
  const m = {
    disc: new THREE.MeshBasicMaterial({ map: swirl, color: colour, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    ring: new THREE.MeshStandardMaterial({ color: '#1a1424', emissive: colour, emissiveIntensity: 0.9, roughness: 0.4, flatShading: true }),
    beam: new THREE.MeshBasicMaterial({ color: colour, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
  };
  mats.set(rank, m);
  return m;
}
// the dark crystal frame: an oval ring with jagged shards round its rim, as if the air itself had
// cracked (all one shape, so one draw)
function frameGeometry() {
  const parts = [];
  const ring = new THREE.TorusGeometry(1, 0.07, 6, 40).toNonIndexed();
  ring.scale(W / 2, H / 2, 1);
  parts.push(ring);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const o = new THREE.Object3D();
    o.position.set(Math.cos(a) * W / 2 * 1.08, Math.sin(a) * H / 2 * 1.04, 0);
    o.scale.set(0.35, 0.9 + (i % 3) * 0.35, 0.35);
    o.rotation.z = a - Math.PI / 2;
    o.updateMatrix();
    parts.push(new THREE.OctahedronGeometry(0.5, 0).toNonIndexed().applyMatrix4(o.matrix));
  }
  const pos = [], nor = [];
  for (const p of parts) { pos.push(...p.attributes.position.array); nor.push(...p.attributes.normal.array); p.dispose(); }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return out;
}
function buildGate(g) {
  geo.disc ||= new THREE.CircleGeometry(1, 40);
  geo.frame ||= frameGeometry();
  geo.beam ||= new THREE.CylinderGeometry(0.5, 1.2, 260, 10, 1, true);
  const m = rankMats(g.rank);
  const group = new THREE.Group();
  group.position.set(g.x, heightAt(g.x, g.z), g.z);
  const face = new THREE.Group(); // (turned to face you, so the oval never looks like a thin line)
  face.position.y = H / 2 + 0.3;
  const disc = new THREE.Mesh(geo.disc, m.disc);
  disc.scale.set(W / 2, H / 2, 1);
  face.add(disc, new THREE.Mesh(geo.frame, m.ring));
  const beam = new THREE.Mesh(geo.beam, m.beam);
  beam.position.y = H + 1.5 + 130; // (rising from just above the oval, so it never washes over it)
  const light = new GlowLight(RANK[g.rank].colour, 14, 30, 1.4);
  light.position.y = H / 2;
  group.add(face, beam, light);
  return { group, face };
}

export function createRifts({ scene, say, getPos, inWorld, level, guild, onEnter }) {
  let cleared = null;          // { id: who closed it } (null until the server first answers)
  let owners = {};             // { id: { guild, name } }: the Gates guilds have bought
  const toldOwner = new Set(); // the sales already told of
  const told = new Map();      // id -> what has been told: 'open' | 'broke' | 'closed'
  const built = new Map();     // id -> { group, face }
  let list = [];               // the Gates open now and the breaks of the last few hours
  let checkT = 0, hintAt = null;

  function clear(id) {
    const b = built.get(id);
    if (!b) return;
    scene.remove(b.group);
    built.delete(id);
  }
  // the news, once for each Gate (the first time your game hears, only the fresh ones)
  function news(now) {
    const me = getPos();
    for (const g of list) {
      const was = told.get(g.id);
      if (cleared[g.id]) {
        if (was !== 'closed') { if (was) say(closedText(g, cleared[g.id]), 'exp big'); told.set(g.id, 'closed'); }
      } else if (g.breaks <= now) {
        if (was !== 'broke') { if (was || now - g.breaks < NEWS_MS) say(breakText(g, me), 'hurt big'); told.set(g.id, 'broke'); }
      } else if (!was) {
        if (now - g.opens < NEWS_MS) say(`${openText(g, now, me)} It is marked on your map.`, 'note big');
        told.set(g.id, 'open');
      }
      if (owners[g.id] && !toldOwner.has(g.id)) { toldOwner.add(g.id); if (riftOpen(g, cleared, now)) say(boughtText(g, owners[g.id].name, me), 'note big'); }
    }
    for (const id of [...told.keys()]) if (!list.some((g) => g.id === id)) { told.delete(id); toldOwner.delete(id); }
  }
  // who closed which Gate (from the server, every few seconds)
  function set(map, bought) {
    const first = cleared === null;
    cleared = map || {};
    owners = bought || {};
    // (your first look: the Gates already open are not news; say only how many there are)
    if (first) {
      const now = clockNow();
      list = riftsAround(now, 3 * 3600 * 1000);
      const open = list.filter((g) => riftOpen(g, cleared, now));
      for (const g of list) {
        if (cleared[g.id]) told.set(g.id, 'closed');
        else if (g.breaks <= now) { if (now - g.breaks > NEWS_MS) told.set(g.id, 'broke'); }
        else if (now - g.opens > NEWS_MS) told.set(g.id, 'open');
        if (owners[g.id]) toldOwner.add(g.id);
      }
      if (open.length) {
        // (and the nearest one, from where you stand)
        const me = getPos(), near = open.reduce((a, g) => (Math.hypot(g.x - me.x, g.z - me.z) < Math.hypot(a.x - me.x, a.z - me.z) ? g : a));
        const y = fromYou(near, me);
        say(`🌀 ${open.length} Gate${open.length === 1 ? ' is' : 's are'} open in the realm.${y ? ` The nearest is ${y}.` : ''} They are marked on your map.`, 'note big');
      }
    }
  }

  function tick(dt) {
    swirl && (swirl.rotation -= dt * 0.8);
    const me = getPos();
    for (const b of built.values()) b.face.rotation.y = Math.atan2(me.x - b.group.position.x, me.z - b.group.position.z);
    checkT -= dt;
    if (checkT > 0 || cleared === null) return;
    checkT = 0.5;
    const now = clockNow();
    list = riftsAround(now, 3 * 3600 * 1000);
    news(now);
    // build the open ones near you, take down the rest
    const here = inWorld();
    for (const g of list) {
      const d = Math.hypot(me.x - g.x, me.z - g.z);
      const show = here && riftOpen(g, cleared, now) && d < RIFT_NEAR;
      if (show && !built.has(g.id)) { const b = buildGate(g); scene.add(b.group); built.set(g.id, b); }
      else if (!show) clear(g.id);
      if (!show) continue;
      // close by: what it is; walk in to enter
      const allowed = mayEnter(g, owners, guild());
      if (d < 30 && hintAt !== g.id) {
        hintAt = g.id;
        const R = RANK[g.rank], lv = level();
        if (!allowed) say(`${riftName(g)} · bought by the guild ${owners[g.id].name}. Only its members may go in.`, 'note');
        else say(`${riftName(g)} · monsters Lv ${R.lv[0]}-${R.lv[1]} · breaks in ${timeLeft(g.breaks - now)}. ${owners[g.id] ? 'Your guild bought it. ' : ''}${lv < R.lv[0] ? 'It is far above your level! ' : ''}Walk into it to go in.`, lv < R.lv[0] ? 'hurt' : 'note');
      }
      if (d < RIFT_ENTER && allowed) { hintAt = null; onEnter(g); return; }
    }
    for (const id of [...built.keys()]) if (!list.some((g) => g.id === id)) clear(id);
    if (hintAt !== null && !list.some((g) => g.id === hintAt && Math.hypot(me.x - g.x, me.z - g.z) < 40)) hintAt = null;
  }

  return {
    set, tick,
    known: () => cleared !== null,
    // can this Gate still be entered (and its dungeon still stand)?
    stillOpen: (id) => riftOpen(list.find((g) => g.id === id) || riftsAround(clockNow(), 0).find((g) => g.id === id), cleared, clockNow()),
    closedBy: (id) => cleared?.[id] || null,
    markClosed(id, by) { if (cleared) cleared[id] = by; },
    // for the map and the guild window: the Gates open now, with the guild that bought each
    open: (now = clockNow()) => (cleared === null ? [] : riftsAround(now, 0).filter((g) => riftOpen(g, cleared, now)).map((g) => ({ ...g, owner: owners[g.id]?.name || null, ownerId: owners[g.id]?.guild ?? null }))),
    allowed: (g) => mayEnter(g, owners, guild()),
    // the breaks on the march to their towns (breakmarch.js), and for the map, where each band is now
    marching: (now = clockNow()) => (cleared === null ? [] : list.filter((g) => !cleared[g.id] && g.breaks <= now && marchAt(g, now))),
    marchingNow(now = clockNow()) { return this.marching(now).map((g) => ({ ...g, at: marchAt(g, now) })); },
    markBought(id, owner) { owners = { ...owners, [id]: owner }; toldOwner.add(id); },
    debugList: () => list.map((g) => ({ ...g, open: riftOpen(g, cleared, clockNow()), by: cleared?.[g.id] || null, built: built.has(g.id) })),
    dispose() { for (const id of [...built.keys()]) clear(id); },
  };
}
