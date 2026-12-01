// The tutorial for new players: a short card at the bottom of the screen walks a newcomer through
// the first things to know, one step at a time. Steps that need you somewhere show a gold arrow on
// the card (pointing the way from where the camera looks, with how far it is) and a beam of light
// in the world over the spot. Steps about a place also show a little map of the city on the card,
// with the place marked in gold and you in red (the Academies, all ten of them, and the Butcher).
// Steps about a window point at the button that opens it and end when you open it. It can be
// skipped, is shown once per account, and replayed from Settings.
//
// It never says what a character will become later on: it only covers what a newcomer can see.
import { placesWithPositions } from './data/world-layout.mjs';
import { CITY_R } from './data/citylevels.mjs';
import { cityPlan } from './data/citylayout.mjs';
import { houseDoor, familyOfChar, ACADEMIES, ACADEMY_W, ACADEMY_D, SCHOOLS, isChild } from './data/birth.mjs';
import { allFarms, butcherOf } from './data/farms.mjs';
import { codeFor, keyName } from './data/controls.mjs';
import { drawCityPlan } from './world/cityplan.js';
import { butcherMark } from './mapview.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const key = (id) => `<kbd>${esc(keyName(codeFor(id)))}</kbd>`;
const touchScreen = () => matchMedia('(pointer: coarse)').matches;
const metres = (d) => (d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`);

// Where things are in a great city (in the world): the middle of the Academy row, a shop door on
// the market street, the Butcher on the city's farm, and your family's front door
function cityTargets(place, character) {
  const plan = cityPlan();
  const front = (b) => ({ x: place.x + b.x + (b.door?.x || 0) + b.fx * (b.d / 2 + 2), z: place.z + b.z + (b.door?.z || 0) + b.fz * (b.d / 2 + 2) });
  const fam = familyOfChar(character);
  const home = fam && fam.city === place.id ? houseDoor(fam.city, fam.house) : null;
  const farm = allFarms().find((f) => f.place === place.id);
  return {
    place,
    academy: plan.academies.length ? front(plan.academies[Math.floor(plan.academies.length / 2)]) : null,
    butcher: farm ? butcherOf(farm) : null,
    home: home && { x: home.x, z: home.z },
  };
}

// the city to guide you round: your family's (a child), or the nearest great city
function pickCity(character, at) {
  const fam = familyOfChar(character);
  const places = placesWithPositions().filter((p) => p.city && !p.monster);
  if (character.child && fam) { const own = places.find((p) => p.id === fam.city); if (own) return own; }
  let best = null, bd = Infinity;
  for (const p of places) {
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    if (d < bd) { bd = d; best = p; }
  }
  return best && bd < 1500 ? best : null;
}

// The little map on a step's card: the city's plan, north up, with the step's place marked in gold.
// Drawn once when the step opens; `you(ctx, x, z)` then puts your arrow on it each frame.
const MAP_PX = 220;
function drawStepMap(canvas, T, what) {
  const place = T.place, target = T[what === 'academies' ? 'academy' : what];
  const half = Math.max(CITY_R + 20, Math.hypot(target.x - place.x, target.z - place.z) + 70);
  const scale = window.devicePixelRatio > 1 ? 2 : 1, k = (MAP_PX * scale) / (half * 2);
  canvas.width = canvas.height = MAP_PX * scale;
  const at = (x, z) => [(x - place.x + half) * k, (z - place.z + half) * k];
  const base = document.createElement('canvas');
  base.width = base.height = canvas.width;
  const ctx = base.getContext('2d');
  ctx.fillStyle = '#3d5a32'; ctx.fillRect(0, 0, base.width, base.height);
  drawCityPlan(ctx, place, at, k, 1, false);
  // dimmed, so the place this step is about stands out
  ctx.fillStyle = 'rgba(10, 8, 4, 0.45)'; ctx.fillRect(0, 0, base.width, base.height);
  const tag = (text, x, y) => {
    ctx.font = `700 ${12 * scale}px Cinzel, Georgia, serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width;
    x = Math.min(base.width - w / 2 - 4, Math.max(w / 2 + 4, x));
    ctx.lineWidth = 4 * scale; ctx.strokeStyle = 'rgba(10, 6, 2, 0.9)'; ctx.strokeText(text, x, y);
    ctx.fillStyle = '#ffe48a'; ctx.fillText(text, x, y);
  };
  ctx.lineWidth = 2.5 * scale; ctx.strokeStyle = '#ffd23a';
  if (what === 'academies') {
    // every Academy, in its roof's colour with a bright gold edge, and a band round the whole row
    let sx = 0, sz = 0;
    for (const a of ACADEMIES) {
      const c = Math.cos(a.rot), s = Math.sin(a.rot);
      ctx.beginPath();
      [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v], i) => {
        const lx = (u * ACADEMY_W * 0.8), lz = (v * ACADEMY_D * 1.1);
        const [px, py] = at(place.x + a.x + lx * c + lz * s, place.z + a.z - lx * s + lz * c);
        if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      });
      ctx.closePath(); ctx.fillStyle = SCHOOLS[a.school].roof; ctx.fill(); ctx.stroke();
      sx += a.x; sz += a.z;
    }
    sx /= ACADEMIES.length; sz /= ACADEMIES.length;
    // the name, a little further out from the middle than the row
    const out = 1 + 60 / Math.hypot(sx, sz);
    tag(`${ACADEMIES.length} Academies`, ...at(place.x + sx * out, place.z + sz * out));
  } else {
    // the farm round him, then his mark
    const farm = allFarms().find((f) => f.place === place.id);
    if (farm) {
      const c = Math.cos(farm.rot), s = Math.sin(farm.rot), H = 20;
      ctx.beginPath();
      [[-H, -H], [H, -H], [H, H], [-H, H]].forEach(([lx, lz], i) => { const [px, py] = at(farm.x + lx * c + lz * s, farm.z - lx * s + lz * c); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
      ctx.closePath(); ctx.fillStyle = '#8a7a3a'; ctx.fill();
    }
    const [x, y] = at(target.x, target.z);
    butcherMark(ctx, x, y, 9 * scale);
    tag('Salvager', x, y + (y > base.height / 2 ? -18 : 18) * scale);
  }
  const out = canvas.getContext('2d');
  // (yaw: the camera looks along (-sin yaw, -cos yaw), so the arrow turns by -yaw from north)
  return (x, z, yaw) => {
    out.drawImage(base, 0, 0);
    let [px, py] = at(x, z);
    const m = 8 * scale;
    px = Math.min(canvas.width - m, Math.max(m, px)); py = Math.min(canvas.height - m, Math.max(m, py));
    out.save(); out.translate(px, py); out.rotate(-yaw);
    out.fillStyle = '#e0301f'; out.strokeStyle = '#fff4d8'; out.lineWidth = 1.5 * scale;
    const r = 7 * scale;
    out.beginPath(); out.moveTo(0, -r); out.lineTo(r * 0.6, r * 0.7); out.lineTo(0, r * 0.35); out.lineTo(-r * 0.6, r * 0.7); out.closePath();
    out.fill(); out.stroke(); out.restore();
  };
}

// The steps. `when` is what ends a step: 'next' (its button), 'moved', a window opening
// ({ panel }), an event in the world ({ event, test }), or reaching its target ({ near }).
// `map`: show the little city map with this place marked ('academies' or 'butcher').
function buildSteps(character, T) {
  const child = isChild(character);
  const move = touchScreen()
    ? 'Drag your thumb on the <b>left half</b> of the screen to walk. Push further to run. The round button jumps.'
    : `Walk with ${key('forward')} ${key('left')} ${key('back')} ${key('right')}. Hold ${key('run')} to run, ${key('jump')} to jump.`;
  const look = touchScreen()
    ? 'Drag on the <b>right half</b> of the screen to turn. Pinch to zoom.'
    : 'Click the game once, then move the mouse to look around. Scroll to zoom.';
  const steps = [
    { id: 'hello', title: 'Welcome', text: `${child ? 'You were just born to a family in this city, made by your two parents. Your frame is 4 years old.' : 'Welcome to the realm.'} This guide shows you the basics and where the important places are.`, when: 'next', button: 'Start' },
    { id: 'move', title: 'Walking', text: `${move} Take a few steps now.`, when: 'moved' },
    { id: 'look', title: 'Looking around', text: look, when: 'next' },
  ];
  if (child && T?.home) steps.push({ id: 'parents', title: 'Your parents', text: `Your parents are by your front door. Walk up to one and press ${key('interact')} to talk. Visit them often.`, target: T.home, label: 'Your home', when: { event: 'npc', test: (d) => d?.kind === 'parent' && d.mine } });
  if (child && T?.academy) steps.push({ id: 'academies', title: `${ACADEMIES.length} Academies to choose from`, map: 'academies', target: T.academy, label: 'Academy Street', button: 'Got it', when: { near: 25 },
    text: `On <b>Academy Street</b> there are <b>${ACADEMIES.length} Academies side by side</b> (in gold on the map below; you are the red arrow), one for each way of life: ${ACADEMIES.map((a) => `${SCHOOLS[a.school].icon} ${esc(SCHOOLS[a.school].academy.replace(/^Academy of (the )?/, '').replace(/'? Academy$/, ''))}`).join(', ')}. Pick one, go in and register at the counter (${key('interact')}).` });
  steps.push(
    { id: 'status', title: 'Your Status', text: `Press ${key('status')} (or ☰ then Status) to see your level, HP, GP and stats.`, point: '.menu-btn', when: { panel: 'status' } },
    { id: 'bars', title: 'Your bars', text: '<b>HP</b> is health, <b>GP</b> is for skills, <b>Fatigue</b> means sleep soon, <b>Energy</b> means charge up soon, and <b>EXP</b> fills up to level you up.', point: '.hud-card', when: 'next' },
    { id: 'bag', title: 'Your Bag', text: `Press ${key('bag')} to open your Bag. ${child ? 'Your parents packed you energy cells: tap one to use it when your Energy runs low.' : 'Tap an item to use it or wear it.'}`, point: '.menu-btn', when: { panel: 'bag' } },
    { id: 'map', title: 'The map', text: `Tap the little map, or press ${key('map')}, for the world map. Zoom in on a city to see every building by name.`, point: '#minimap', when: { panel: 'map' } },
  );
  if (T?.butcher) steps.push({ id: 'butcher', title: 'The Salvager', map: 'butcher', target: T.butcher, label: 'Salvager', button: 'Got it', when: { near: 8 },
    text: `Charged cells come from the <b>Salvager</b>. He is on the <b>farm just outside the city walls</b> (every town and village has a farm with a Salvager). Buy cells there, or drag a beaten animal to him and he strips it for you. The 🔋 on the map below, and on your own map, shows where he is.` });
  steps.push(
    { id: 'buy', title: 'The Shop', text: `Press ${key('shop')} anywhere for the Shop. Better gear unlocks as you level up.`, when: { panel: 'shop' }, button: 'Next' },
    { id: 'quests', title: 'Quests', text: `Press ${key('quests')} for Quests. Do what one asks, then claim EXP and coins.`, point: '.menu-btn', when: { panel: 'quests' } },
    { id: 'settings', title: 'Settings', text: `Press ${key('settings')} for Settings. You can replay this guide from there.`, when: { panel: 'settings' }, button: 'Next' },
    { id: 'done', title: 'You are ready', text: `Your next goal is shown at the bottom of the screen with an arrow. Night is dangerous outside the city, and outside the gates other players may attack you. All keys are in the Key Guide (${key('help')}).`, when: 'next', button: 'Finish' },
  );
  return steps;
}

// The tutorial itself. `host` is the game screen; `getWorld()` the running world (see world.js
// guideView and setGuide); `onEnd(finished)` is called once when it is finished or skipped.
export function startTutorial(host, { character, getWorld, onEnd, storeKey }) {
  const world0 = getWorld();
  const at = world0?.guideView?.() || character.location || { x: 0, z: 0 };
  const city = pickCity(character, at);
  const T = city ? cityTargets(city, character) : null;
  const steps = buildSteps(character, T);
  let index = 0;
  try { const saved = Number(localStorage.getItem(storeKey)); if (saved > 0 && saved < steps.length) index = saved; } catch { /* private window */ }

  const card = document.createElement('div');
  card.className = 'tut-card';
  card.setAttribute('role', 'dialog');
  card.setAttribute('aria-label', 'Tutorial');
  const pointer = document.createElement('div');
  pointer.className = 'tut-pointer hidden';
  pointer.setAttribute('aria-hidden', 'true');
  host.append(card, pointer);

  let startPos = null, ended = false, raf = 0, lastText = '', youOnMap = null, lastYou = '';
  const step = () => steps[index];

  function draw() {
    const s = step();
    const w = s.when;
    const showNext = w === 'next' || s.button;
    card.innerHTML = `
      <div class="tut-top"><span class="tut-count">${index + 1} / ${steps.length}</span><button type="button" class="tut-skip" data-tut-skip>Skip tutorial</button></div>
      <div class="tut-body">
        ${s.target ? '<div class="tut-compass"><svg class="tut-arrow" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 3 33 34 20 26 7 34Z"/></svg><span class="tut-dist"></span></div>' : ''}
        <div class="tut-words"><h3>${esc(s.title)}</h3><p>${s.text}</p>${s.target ? `<p class="tut-where"></p>` : ''}</div>
      </div>
      ${s.map ? '<canvas class="tut-map" aria-label="Map of the city: the place is in gold, you are the red arrow"></canvas>' : ''}
      ${showNext ? `<div class="tut-actions"><button type="button" class="gold-button" data-tut-next>${esc(s.button || 'Next')}</button></div>` : ''}`;
    lastText = ''; lastYou = '';
    startPos = null;
    youOnMap = s.map ? drawStepMap(card.querySelector('.tut-map'), T, s.map) : null;
    getWorld()?.setGuide?.(s.target || null);
    try { localStorage.setItem(storeKey, String(index)); } catch { /* private window */ }
  }

  function advance() {
    if (ended) return;
    index++;
    if (index >= steps.length) { end(true); return; }
    draw();
  }

  function end(finished) {
    if (ended) return;
    ended = true;
    cancelAnimationFrame(raf);
    getWorld()?.setGuide?.(null);
    card.remove(); pointer.remove();
    try { localStorage.removeItem(storeKey); } catch { /* private window */ }
    onEnd?.(finished);
  }

  card.addEventListener('click', (e) => {
    if (e.target.closest('[data-tut-skip]')) end(false);
    else if (e.target.closest('[data-tut-next]')) advance();
  });
  // keep clicks on the card from reaching the game (which would capture the mouse)
  for (const type of ['pointerdown', 'mousedown', 'touchstart']) card.addEventListener(type, (e) => e.stopPropagation(), { passive: true });

  // each frame: the arrow, the distance, the pointer at a button, and whether you've walked
  function tick() {
    raf = requestAnimationFrame(tick);
    const s = step();
    const world = getWorld();
    const v = world?.guideView?.();
    if (v && s.when === 'moved') {
      if (!startPos) startPos = { x: v.x, z: v.z };
      else if (Math.hypot(v.x - startPos.x, v.z - startPos.z) > 5) { advance(); return; }
    }
    if (youOnMap && v) {
      const key = `${Math.round(v.x)},${Math.round(v.z)},${Math.round(v.yaw * 20)}`;
      if (key !== lastYou) { lastYou = key; youOnMap(v.x, v.z, v.yaw); }
    }
    if (s.target && v) {
      const where = card.querySelector('.tut-where'), arrow = card.querySelector('.tut-arrow'), dist = card.querySelector('.tut-dist');
      const dx = s.target.x - v.x, dz = s.target.z - v.z, d = Math.hypot(dx, dz);
      if (s.when.near && !v.inside && !v.depth && d < s.when.near) { advance(); return; }
      // the camera looks along (-sin yaw, -cos yaw); its right is (cos yaw, -sin yaw)
      const fx = -Math.sin(v.yaw), fz = -Math.cos(v.yaw);
      const ang = Math.atan2(dx * -fz + dz * fx, dx * fx + dz * fz);
      if (arrow) arrow.style.transform = `rotate(${ang}rad)`;
      const text = v.inside ? 'Step outside first, then follow the arrow.' : v.depth ? 'Climb back up to the surface first.' : `${s.label}: ${d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`} away`;
      if (text !== lastText) { lastText = text; if (where) where.textContent = text; if (dist) dist.textContent = d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`; }
    }
    // the bouncing pointer next to the button a step is about
    const el = s.point && !document.querySelector('#overlay:not(.hidden)') ? document.querySelector(s.point) : null;
    const r = el?.getBoundingClientRect();
    if (r && r.width) {
      const hr = host.getBoundingClientRect();
      // point from below the button (from its left when it sits at the very top right)
      pointer.classList.remove('hidden');
      pointer.style.left = `${r.left - hr.left + r.width / 2}px`;
      pointer.style.top = `${r.bottom - hr.top + 6}px`;
    } else pointer.classList.add('hidden');
  }

  draw();
  raf = requestAnimationFrame(tick);

  return {
    // a window opened (`panel`), or something happened in the world (from main.js onEvent)
    saw(kind, data) {
      if (ended) return;
      const s = step(), w = s.when;
      if (!w || typeof w !== 'object') return;
      if (kind === 'panel' && (w.panel === data || w.panels?.includes(data))) { advance(); return; }
      if (kind !== 'panel') {
        if (w.event === kind && (!w.test || w.test(data))) { advance(); return; }
        for (const [ev, test] of w.events || []) if (ev === kind && (!test || test(data))) { advance(); return; }
      }
    },
    // the world was rebuilt (for example after dying): put the beam back
    refresh() { if (!ended) getWorld()?.setGuide?.(step().target || null); },
    stop: () => end(false),
    get running() { return !ended; },
  };
}
