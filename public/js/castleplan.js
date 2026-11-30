// The Emperors' Castle's own windows: its map (inside the castle the Map key and the corner map
// show the castle's floors, drawn from the same plan the walls are built from), the Training
// Hall's window and bout, and the Crown Room's.
import * as P from './data/castleplan.mjs';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const FLOORS = ['Ground floor', 'Upper floor', 'Third floor'];
// which floor a height is on
export const floorOf = (y = 0, z = 0) => (z < 0 ? 0 : y > P.TOP_Y - 0.9 ? 2 : y > P.UP_Y - 0.9 ? 1 : 0);

// One floor of the castle as SVG. The great door is at the bottom, the Throne Hall at the top.
// `here`: where you are ({ x, z, y }) if you are on this floor; `small`: no words (the corner map)
function floorSvg(floor, here, small = false) {
  const { HALL, WARD, COURT, THRONE, STAIR, LANDING, FLIGHTS, GALLERY, ROOMS, TOP_STAIR, TOP_HALL, CROWN, DOOR, BOUNDS } = P;
  const top = floor === 2 ? HALL.z1 : BOUNDS.z1, bottom = floor === 0 ? WARD.z0 : 0;
  const x0 = floor === 2 ? TOP_STAIR.x0 - 10 : BOUNDS.x0, x1 = floor === 1 ? TOP_STAIR.x1 : floor === 2 ? CROWN.x1 : -BOUNDS.x0;
  const y = (z) => top - z;
  const rect = (r, cls, extra = '') => `<rect x="${r.x0}" y="${y(r.z1)}" width="${r.x1 - r.x0}" height="${r.z1 - r.z0}" class="${cls}" ${extra}/>`;
  const label = (x, z, text, cls = 'cp-label') => (small ? '' : `<text x="${x}" y="${y(z)}" class="${cls}" text-anchor="middle">${esc(text)}</text>`);
  const steps = (r) => Array.from({ length: 7 }, (_, i) => (r.axis === 'z'
    ? `<line x1="${r.x0}" x2="${r.x1}" y1="${y(r.z0 + ((i + 0.5) * (r.z1 - r.z0)) / 7)}" y2="${y(r.z0 + ((i + 0.5) * (r.z1 - r.z0)) / 7)}" class="cp-step"/>`
    : `<line y1="${y(r.z0)}" y2="${y(r.z1)}" x1="${r.x0 + ((i + 0.5) * (r.x1 - r.x0)) / 7}" x2="${r.x0 + ((i + 0.5) * (r.x1 - r.x0)) / 7}" class="cp-step"/>`)).join('');
  const stairs = (r) => rect(r, 'cp-stairs') + steps(r);
  const rooms = ROOMS.filter((r) => r.floor === floor).map((r) => {
    const words = r.name.split(' '), cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2;
    return rect(r, r.id === 'training' ? 'cp-room cp-train' : r.rent || r.id === 'council' ? 'cp-room cp-meet' : 'cp-room')
      + `<rect x="${r.door.x - 0.8}" y="${y(r.door.z) - 0.35}" width="1.6" height="0.7" class="cp-door"/>`
      + (words.length > 1 && r.x1 - r.x0 < 16 ? label(cx, cz + 1, words.slice(0, -1).join(' '), 'cp-room-label') + label(cx, cz - 1.2, words.at(-1), 'cp-room-label') : label(cx, cz - 0.4, r.name, 'cp-room-label'));
  }).join('');
  const wings = floor < 2 ? [1, -1].map((s) => rect(P.wingRect(s), 'cp-hallway') + label(s * (HALL.x1 + P.WING.len / 2), 16.4, s > 0 ? 'East hallway' : 'West hallway', 'cp-label cp-small')).join('') : '';
  // the Long Halls and the Cross Hall that join the wings round the back
  const [east, west, cross] = P.LONG_HALLS;
  const long = floor < 2 ? P.LONG_HALLS.map((r) => rect(r, 'cp-hallway')).join('') + label(0, cross.z0 + 2.4, 'Cross Hall', 'cp-label cp-small')
    + [east, west].map((r) => `<text class="cp-label cp-small" text-anchor="middle" transform="translate(${(r.x0 + r.x1) / 2 + 1} ${y(54)}) rotate(-90)">${small ? '' : r.name}</text>`).join('') : '';
  let body = '';
  if (floor === 0) {
    body = rect(WARD, 'cp-ward') + rect({ x0: -4.5, x1: 4.5, z0: WARD.z0, z1: 0 }, 'cp-walk')
      + [1, -1].map((s) => rect({ x0: s > 0 ? 8 : -27, x1: s > 0 ? 27 : -8, z0: -38, z1: -8 }, 'cp-yard') + label(s * 17.5, -24, 'Training ground', 'cp-label cp-small')).join('')
      + rect(HALL, 'cp-reception') + rect(COURT, 'cp-court') + rect(THRONE, 'cp-hall')
      + `<circle cx="0" cy="${y((COURT.z0 + COURT.z1) / 2)}" r="6" class="cp-yard"/>`
      + long + wings + rooms + stairs(STAIR)
      + rect({ x0: -0.9, x1: 0.9, z0: 83.2, z1: 84.8 }, 'cp-throne') + rect({ x0: 11.3, x1: 14.7, z0: 7.6, z1: 8.5 }, 'cp-desk')
      + `<rect x="${-DOOR.half}" y="${y(0) - 0.5}" width="${DOOR.half * 2}" height="1" class="cp-door"/><rect x="-1.2" y="${y(WARD.z0) - 0.5}" width="2.4" height="1" class="cp-door"/>`
      + label(0, WARD.z0 + 2, 'Gate') + label(0, -3, 'Great door', 'cp-label cp-small') + label(-13, 4, 'Entrance Hall') + label(13, 5.2, 'Head Butler', 'cp-label cp-small')
      + label(0, 12, 'Grand stairs', 'cp-label cp-small') + label(0, COURT.z0 + 3, 'Inner Court') + label(0, (COURT.z0 + COURT.z1) / 2 - 8, 'Royal training ring', 'cp-label cp-small')
      + label(0, THRONE.z0 + 6, 'Throne Hall') + label(0, 80.6, 'Throne', 'cp-label cp-small');
  } else if (floor === 1) {
    body = rect(HALL, 'cp-void') + GALLERY.map((g) => rect(g, 'cp-gallery')).join('') + rect({ ...LANDING }, 'cp-gallery') + stairs(STAIR) + FLIGHTS.map(stairs).join('')
      + long + wings + rooms + stairs(TOP_STAIR)
      + label(0, 1.8, 'Gallery') + label(0, 31.4, 'Landing', 'cp-label cp-small') + label(0, 12, 'Open to the hall below', 'cp-label cp-small') + label(TOP_STAIR.x0 + 5, 22.2, 'Up', 'cp-label cp-small');
  } else {
    body = stairs(TOP_STAIR) + rect({ ...TOP_HALL, x0: TOP_STAIR.x1 }, 'cp-hallway') + rect(CROWN, 'cp-room cp-meet')
      + rect({ x0: CROWN.x0 + 13, x1: CROWN.x0 + 14.6, z0: 16.2, z1: 17.8 }, 'cp-throne')
      + label(TOP_STAIR.x0 + 5, 22.2, 'Down', 'cp-label cp-small') + label(TOP_HALL.x0 + 18, 22.2, 'Hall', 'cp-label cp-small') + label(CROWN.x0 + 8, 12, 'Crown Room');
  }
  const you = here ? `<g transform="translate(${here.x} ${y(here.z)})"><circle r="${small ? 2 : 1.1}" class="cp-you"/>${small ? '' : '<text y="-1.8" class="cp-you-label" text-anchor="middle">You</text>'}</g>` : '';
  return `<svg viewBox="${x0 - 1} ${-1} ${x1 - x0 + 2} ${top - bottom + 2}" class="cp-svg" role="img" aria-label="${FLOORS[floor]} of the castle">${body}${you}</svg>`;
}

// The castle's map window. `here` is world.indoors(); `show`: the floor being looked at (yours, if not given)
export function renderCastlePlan(el, here, show = null) {
  const mine = floorOf(here?.y, here?.z), floor = show ?? mine;
  const zone = here ? P.roomOf(here.zone)?.name || { ward: 'the Castle Ward', hall: 'the Entrance Hall', court: 'the Inner Court', throne: 'the Throne Hall', tophall: 'the third-floor hall', crown: 'the Crown Room' }[here.zone] || 'a hallway' : '';
  el.innerHTML = `
    <div class="status-window map-window castle-plan" role="dialog" aria-label="Map of the Emperors' Castle">
      <button type="button" class="sw-close" data-close aria-label="Close">×</button>
      <h2>The Emperors' Castle</h2>
      <div class="cp-tabs">${FLOORS.map((name, i) => `<button type="button" class="${i === floor ? 'gold-button small' : 'link-button'}" data-castle-floor="${i}">${name}${i === mine ? ' (you are here)' : ''}</button>`).join('')}</div>
      ${floorSvg(floor, floor === mine ? here : null)}
      <p class="map-note">You are in ${esc(zone)}. Inside the castle the map shows its rooms; step out of the gate to see the world map again.</p>
    </div>`;
}

// The corner map while you are in the castle: the floor you are on, with you on it. Returns
// { show(on), update(here) }; a click opens the castle's map.
export function createCastleMini(root, open) {
  const el = document.createElement('button');
  el.type = 'button';
  el.id = 'castle-mini';
  el.className = 'hidden';
  el.setAttribute('aria-label', 'Open the map of the castle');
  el.addEventListener('click', open);
  root.append(el);
  let drawn = '';
  return {
    show(on) { el.classList.toggle('hidden', !on); if (!on) drawn = ''; },
    update(here) {
      if (!here || el.classList.contains('hidden')) return;
      const floor = floorOf(here.y, here.z), key = `${floor}:${Math.round(here.x)}:${Math.round(here.z)}`;
      if (key === drawn) return;
      drawn = key;
      el.innerHTML = `<span class="cm-floor">${FLOORS[floor]}</span>${floorSvg(floor, here, true)}`;
    },
  };
}

// ---------- the Training Hall ----------
// `bout`: the running bout, or null. `ui`: { level, kind, msg }
export function renderCastleTrain(el, ui, bout, myLevel) {
  const level = ui.level || myLevel;
  el.innerHTML = `
    <div class="status-window skills-window" role="dialog" aria-label="Training Hall">
      <button type="button" class="sw-close" data-close aria-label="Close">×</button>
      <h2>Training Hall</h2>
      <p class="bag-hint">Training Master: "Name a level, and I'll put a monster of that level in the ring." Its blows never touch your real health, and beating it wins no EXP and no loot: it is only to test yourself.</p>
      <p class="shop-msg" role="status">${esc(ui.msg || '')}</p>
      <div class="room-form">
        <label>Monster
          <select data-train-kind>${P.TRAIN_KINDS.map((k) => `<option value="${k.id}" ${k.id === ui.kind ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select>
        </label>
        <label>Level <small>(1 to ${P.TRAIN_MAX_LEVEL}; you are level ${myLevel})</small>
          <input type="number" data-train-level min="1" max="${P.TRAIN_MAX_LEVEL}" step="1" value="${level}" inputmode="numeric">
        </label>
        <button type="button" class="gold-button" data-train-start ${bout ? 'disabled' : ''}>Send it in</button>
        ${bout ? '<button type="button" class="link-button" data-train-stop>Stop the bout</button>' : ''}
      </div>
    </div>`;
}
// The bout itself: start(kind, level), stop(text). `world()` is the world; say/showArea tell you
// how it went. Its bars are drawn like a practice bout's at the Colosseum.
export function createCastleTraining({ root, world, game, say, showArea }) {
  const hud = document.createElement('div');
  hud.className = 'arena-hud hidden';
  hud.addEventListener('click', (e) => { if (e.target.closest('[data-train-stop]')) stop('You stop the bout.'); });
  root.append(hud);
  let bout = null;
  const bar = (name, hp, max, side) => `<div class="arena-side ${side}"><b>${esc(name)}</b><span class="arena-bar"><i style="width:${Math.max(0, Math.min(100, (100 * hp) / Math.max(1, max)))}%"></i></span><small>${Math.max(0, Math.round(hp))} / ${Math.round(max)}</small></div>`;
  function draw() {
    let html = '';
    if (bout) { const g = bout.handle.hp(); html = `${bar('You', bout.hp, bout.max, 'me')}<div class="arena-mid"><b>Training</b><button type="button" class="link-button" data-train-stop>Stop</button></div>${bar(bout.name, g.hp, g.max, 'foe')}`; }
    hud.classList.toggle('hidden', !html);
    if (hud.innerHTML !== html) hud.innerHTML = html;
  }
  setInterval(draw, 250);
  function stop(text) {
    if (!bout) return;
    const b = bout;
    bout = null;
    b.handle.stop();
    if (text) { say(text, 'exp'); showArea(text); }
    draw();
  }
  function start(kindId, level) {
    stop();
    const kind = P.TRAIN_KINDS.find((k) => k.id === kindId) || P.TRAIN_KINDS[0], lv = P.trainLevel(level), max = game().stats().hp;
    const b = { hp: max, max, name: `${kind.name} Lv ${lv}` };
    b.handle = world()?.castleTrain(kind.id, lv, {
      onStrike(dmg) { b.hp -= dmg; if (b.hp <= 0) stop(`The ${kind.name} knocks you down. No harm done: try again when you are ready.`); },
      onYield() { stop(`The ${kind.name} (level ${lv}) yields. Well fought!`); },
      onLeave() { stop('You leave the ring: the bout is over.'); },
    });
    if (!b.handle) return 'Stand in the Training Hall to start a bout.';
    bout = b;
    say(`A level ${lv} ${kind.name} steps into the ring!`, 'note');
    draw();
    return '';
  }
  return { start, stop, get bout() { return bout; } };
}

// ---------- the Crown Room ----------
// Only an Emperor sits at the Emperor's seat; from it they rule: their nation's laws and offices,
// and the castle's chambers.
export function renderCrown(el, { emperor, nation }) {
  el.innerHTML = `
    <div class="status-window skills-window" role="dialog" aria-label="The Crown Room">
      <button type="button" class="sw-close" data-close aria-label="Close">×</button>
      <h2>The Crown Room</h2>
      ${emperor ? `<p class="bag-hint">You take the Emperor's seat${nation ? ` as Emperor of <b>${esc(nation)}</b>` : ''}. From here you rule: set your nation's laws, taxes and offices, and open the castle's chambers for meetings and private business.</p>
        <div class="room-form">
          <button type="button" class="gold-button" data-crown="nations">Rule your nation (laws, taxes, ministers)</button>
          <button type="button" class="gold-button" data-crown="rooms">Open a chamber for a meeting</button>
        </div>`
    : '<p class="bag-hint">This is the Emperor\'s seat, where the realm\'s great decisions are made. Only an Emperor (the founder of a nation) may sit here and rule from it.</p>'}
    </div>`;
}
