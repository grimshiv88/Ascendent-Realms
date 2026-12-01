// The Land card on a player's card on the Admin Board (admin.html): everything they own, on a map
// and in lists, and the owner taking any of it back or giving them more (server/adminland.js).
//   - The map: the World view marks each piece of their land; tap one (or anywhere) to look closer.
//     Close up, their plots are gold, other players' grey; drag to move, wheel or +/- to zoom.
//     With "Pick plots" on, tap or sweep across squares to pick them: their own to take back, free
//     ones to give. Picked squares have a blue edge.
//   - The lists: each piece of land (plots side by side), caves, city houses, islands and the
//     mini-continents they founded, each with Take back; and forms to give a cave, a house or a land.
// The player's open game hears of every change at once (beam of light and a line) and loads the land again.
import { drawWorldMap, worldMapVersion } from './world/mapdraw.js';
import { colourOf } from './world/terrainmap.js';
import { sample, PLOT, toMap, toWorld, PLACES, WILD_LANDS } from './data/world-layout.mjs';
import { PURPOSES } from './data/land.mjs';
import { allCaves } from './data/depths.mjs';
import { cityPlan } from './data/citylayout.mjs';
import { xz, readXZ } from './coords.js';

const board = () => window.adminBoard; // (call, say, openId: from the board's own script)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const key = (ix, iz) => `${ix},${iz}`;
const H = 440;                  // the map's height on screen (px)
const MIN_S = 1, MAX_S = 40;    // close up: screen pixels for one plot (20 m)
const TERRAIN_CELLS = 14000;    // the most ground samples for one close-up picture (kept small: no lag)

let id = null, data = null, busy = false;
// the map: 'world' or 'close', the close-up's middle (world metres) and scale (px per plot)
const view = { mode: 'world', cx: 0, cz: 0, s: 8, pick: false };
let mine = new Set(), others = new Set(), picked = new Set();
let terrain = null; // { canvas, x0, z0, x1, z1 } the ground last painted
let paintTimer = 0;

const root = document.createElement('div');
root.className = 'land-card';

// ---------- the pieces of their land: plots side by side (or nearly) are one piece ----------
function areas(plots) {
  const left = new Map(plots.map((p) => [key(p.ix, p.iz), p]));
  const out = [];
  for (const start of plots) {
    if (!left.has(key(start.ix, start.iz))) continue;
    const list = [], todo = [start];
    left.delete(key(start.ix, start.iz));
    while (todo.length) {
      const p = todo.pop();
      list.push(p);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) {
        const k = key(p.ix + dx, p.iz + dz), q = left.get(k);
        if (q) { left.delete(k); todo.push(q); }
      }
    }
    const ix = list.reduce((s, p) => s + p.ix, 0) / list.length, iz = list.reduce((s, p) => s + p.iz, 0) / list.length;
    const near = PLACES.map((pl) => ({ pl, d: Math.hypot(toWorld(pl.px, pl.py).x - (ix + 0.5) * PLOT, toWorld(pl.px, pl.py).z - (iz + 0.5) * PLOT) })).sort((a, b) => a.d - b.d)[0];
    out.push({ plots: list, x: (ix + 0.5) * PLOT, z: (iz + 0.5) * PLOT, near: near ? `${near.d < 1500 ? 'by' : 'from'} ${near.pl.name}${near.d >= 1500 ? ` (${Math.round(near.d / 100) / 10} km)` : ''}` : '',
      built: list.reduce((s, p) => s + p.pieces, 0), rented: list.filter((p) => p.rentedFrom).length });
  }
  return out.sort((a, b) => b.plots.length - a.plots.length);
}

// ---------- drawing ----------
const canvas = () => root.querySelector('canvas.land-map');
function draw() {
  const cv = canvas();
  if (!cv || !cv.isConnected || !cv.closest('details')?.open) return;
  const w = Math.max(280, Math.round(cv.parentElement.clientWidth));
  if (cv.width !== w) { cv.width = w; cv.height = H; }
  const ctx = cv.getContext('2d');
  if (view.mode === 'world') return drawWorld(cv, ctx);
  drawClose(cv, ctx);
}
// the whole world, each piece of their land (and their caves, houses' cities and islands) marked
function drawWorld(cv, ctx) {
  ctx.fillStyle = '#0e0b07'; ctx.fillRect(0, 0, cv.width, cv.height);
  // the map keeps its shape (1600 × 1000), in the middle of the box
  const k = Math.min(cv.width / 1600, cv.height / 1000), w = 1600 * k, h = 1000 * k, ox = (cv.width - w) / 2, oy = (cv.height - h) / 2;
  const tmp = worldCanvas(); // (drawn once, then reused)
  ctx.drawImage(tmp, ox, oy, w, h);
  const at = (x, z) => { const p = toMap(x, z); return [ox + p.x * k, oy + p.y * k]; };
  const dot = (x, z, colour, r, label) => {
    const [sx, sy] = at(x, z);
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fillStyle = colour; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = '#1a1206'; ctx.stroke();
    if (label) { ctx.font = 'bold 12px Oswald, sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(label, sx + r + 3, sy + 4); ctx.fillStyle = '#fff4d8'; ctx.fillText(label, sx + r + 3, sy + 4); }
  };
  for (const c of data.caves) { const cv2 = allCaves().find((q) => q.id === c.id); if (cv2) dot(cv2.place.x, cv2.place.z, '#c88aff', 4); }
  for (const hm of data.homes) { const pl = PLACES.find((p) => p.id === hm.city); if (pl) { const p = toWorld(pl.px, pl.py); dot(p.x, p.z, '#3d9bff', 5); } }
  // pieces of land too close to tell apart at this size share one dot
  const dots = [];
  for (const a of areas(data.plots)) {
    const [sx, sy] = at(a.x, a.z), d = dots.find((q) => Math.hypot(q.sx - sx, q.sy - sy) < 12);
    if (d) d.n += a.plots.length; else dots.push({ sx, sy, x: a.x, z: a.z, n: a.plots.length });
  }
  for (const d of dots) dot(d.x, d.z, '#f5c84c', Math.min(9, 4 + Math.log2(d.n)), plural(d.n, 'plot'));
  if (!data.plots.length && !data.caves.length && !data.homes.length) {
    ctx.font = '15px Oswald, sans-serif'; ctx.fillStyle = '#f4ead2'; ctx.textAlign = 'center';
    ctx.fillText('No land, caves or houses. Tap a place to look closer and give them land there.', cv.width / 2, 24); ctx.textAlign = 'start';
  }
}
let worldPic = null;
let worldPicVer = -1;
function worldCanvas() {
  if (worldPic && worldPicVer === worldMapVersion()) return worldPic;
  worldPic ||= document.createElement('canvas');
  worldPic.width = 1600; worldPic.height = 1000;
  worldPicVer = worldMapVersion(); // (drawn again once the painted relief is ready)
  drawWorldMap(worldPic);
  return worldPic;
}
// close up: the real ground, the plots, the picks
function drawClose(cv, ctx) {
  const { s } = view, W = cv.width;
  const x0 = view.cx - (W / 2) * PLOT / s, z0 = view.cz - (H / 2) * PLOT / s;
  const x1 = x0 + W * PLOT / s, z1 = z0 + H * PLOT / s;
  ctx.fillStyle = '#25445a'; ctx.fillRect(0, 0, W, H);
  if (terrain) {
    // the last picture of the ground, where it belongs now (a new one is painted once the map is still)
    const sx = (terrain.x0 - x0) / PLOT * s, sy = (terrain.z0 - z0) / PLOT * s;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(terrain.canvas, sx, sy, (terrain.x1 - terrain.x0) / PLOT * s, (terrain.z1 - terrain.z0) / PLOT * s);
  }
  if (!terrain || terrain.x0 !== x0 || terrain.z0 !== z0 || terrain.x1 !== x1) { clearTimeout(paintTimer); paintTimer = setTimeout(() => paintGround(x0, z0, x1, z1), 120); }
  const ix0 = Math.floor(x0 / PLOT), iz0 = Math.floor(z0 / PLOT), ix1 = Math.ceil(x1 / PLOT), iz1 = Math.ceil(z1 / PLOT);
  const box = (ix, iz) => [(ix * PLOT - x0) / PLOT * s, (iz * PLOT - z0) / PLOT * s];
  const each = (set, fn) => { for (const k of set) { const [ix, iz] = k.split(',').map(Number); if (ix >= ix0 && ix <= ix1 && iz >= iz0 && iz <= iz1) fn(ix, iz); } };
  // the grid, once the squares are big enough to see
  if (s >= 6) {
    ctx.strokeStyle = 'rgba(0,0,0,0.18)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let ix = ix0; ix <= ix1; ix++) { const [x] = box(ix, 0); ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, H); }
    for (let iz = iz0; iz <= iz1; iz++) { const [, y] = box(0, iz); ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(W, Math.round(y) + 0.5); }
    ctx.stroke();
  }
  const g = s >= 6 ? 1 : 0; // (a gap so the grid shows between squares)
  ctx.fillStyle = 'rgba(70, 70, 78, 0.72)';
  each(others, (ix, iz) => { const [x, y] = box(ix, iz); ctx.fillRect(x + g, y + g, s - g * 2, s - g * 2); });
  const byKey = new Map(data.plots.map((p) => [key(p.ix, p.iz), p]));
  each(mine, (ix, iz) => {
    const [x, y] = box(ix, iz), p = byKey.get(key(ix, iz));
    ctx.fillStyle = p?.rentedFrom ? 'rgba(245, 200, 76, 0.45)' : 'rgba(245, 200, 76, 0.82)';
    ctx.fillRect(x + g, y + g, s - g * 2, s - g * 2);
    if (s >= 10 && p) { ctx.fillStyle = PURPOSES[p.purpose]?.color || '#9aa4b0'; ctx.fillRect(x + s * 0.3, y + s * 0.3, s * 0.4, s * 0.4); }
  });
  ctx.strokeStyle = '#4fc3ff'; ctx.lineWidth = Math.max(1.5, s / 8);
  each(picked, (ix, iz) => { const [x, y] = box(ix, iz); ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, s - ctx.lineWidth, s - ctx.lineWidth); });
  // the towns and cities, by name
  ctx.font = 'bold 12px Oswald, sans-serif'; ctx.textAlign = 'center';
  for (const pl of PLACES) {
    const p = toWorld(pl.px, pl.py);
    if (p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1) continue;
    const sx = (p.x - x0) / PLOT * s, sy = (p.z - z0) / PLOT * s;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.strokeText(pl.name, sx, sy); ctx.fillStyle = '#fff4d8'; ctx.fillText(pl.name, sx, sy);
  }
  ctx.textAlign = 'start';
  root.querySelector('[data-land-where]').textContent = `Middle: ${xz({ x: view.cx, z: view.cz })} · ${Math.round(W * PLOT / s)} m across`;
}
// a picture of the real ground under the close-up, at most TERRAIN_CELLS samples
function paintGround(x0, z0, x1, z1) {
  const span = (x1 - x0) / (z1 - z0);
  const rows = Math.max(8, Math.round(Math.sqrt(TERRAIN_CELLS / span))), cols = Math.max(8, Math.round(rows * span));
  const c = document.createElement('canvas'); c.width = cols; c.height = rows;
  const g = c.getContext('2d'), img = g.createImageData(cols, rows), s = {};
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    sample(x0 + (i + 0.5) / cols * (x1 - x0), z0 + (j + 0.5) / rows * (z1 - z0), s);
    const col = colourOf(s), o = (j * cols + i) * 4;
    img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  terrain = { canvas: c, x0, z0, x1, z1 };
  draw();
}

// ---------- moving round the map, and picking ----------
const plotAt = (cv, e) => {
  const r = cv.getBoundingClientRect(), W = cv.width;
  const x = view.cx + ((e.clientX - r.left) * (W / r.width) - W / 2) * PLOT / view.s, z = view.cz + ((e.clientY - r.top) * (H / r.height) - H / 2) * PLOT / view.s;
  return { ix: Math.floor(x / PLOT), iz: Math.floor(z / PLOT), x, z };
};
function lookAt(x, z, s = view.s) { view.mode = 'close'; view.cx = x; view.cz = z; view.s = s; render(); }
let drag = null;
function onDown(e) {
  const cv = canvas();
  if (e.button > 0) return;
  cv.setPointerCapture(e.pointerId);
  if (view.mode === 'world') { drag = { world: true, x: e.clientX, y: e.clientY }; return; }
  if (view.pick) {
    const p = plotAt(cv, e), k = key(p.ix, p.iz);
    if (others.has(k)) return board().say('That square is another player\'s.');
    drag = { pick: !picked.has(k), seen: new Set() };
    pickAt(p);
    return;
  }
  drag = { x: e.clientX, y: e.clientY, cx: view.cx, cz: view.cz };
}
function pickAt(p) {
  const k = key(p.ix, p.iz);
  if (drag.seen.has(k) || others.has(k)) return;
  drag.seen.add(k);
  if (drag.pick) { if (picked.size >= 2000) return board().say('At most 2000 squares at once.'); picked.add(k); } else picked.delete(k);
  drawPicks(); draw();
}
function onMove(e) {
  if (!drag) return;
  const cv = canvas();
  if (drag.pick != null) return pickAt(plotAt(cv, e));
  if (drag.world) return;
  const r = cv.getBoundingClientRect(), k = cv.width / r.width;
  view.cx = drag.cx - (e.clientX - drag.x) * k * PLOT / view.s;
  view.cz = drag.cz - (e.clientY - drag.y) * k * PLOT / view.s;
  draw();
}
function onUp(e) {
  if (drag?.world && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) {
    // a tap on the world map: look closer there
    const cv = canvas(), r = cv.getBoundingClientRect();
    const k = Math.min(cv.width / 1600, cv.height / 1000), ox = (cv.width - 1600 * k) / 2, oy = (cv.height - 1000 * k) / 2;
    const mx = ((e.clientX - r.left) * cv.width / r.width - ox) / k, my = ((e.clientY - r.top) * cv.height / r.height - oy) / k;
    const p = toWorld(mx, my);
    // (onto the nearest piece of their land, if one is close)
    const near = areas(data.plots).map((a) => ({ a, d: Math.hypot(a.x - p.x, a.z - p.z) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d < 6 * 400) lookAt(near.a.x, near.a.z, 8); else lookAt(p.x, p.z, 4);
  }
  drag = null;
}
function onWheel(e) {
  if (view.mode !== 'close') return;
  e.preventDefault();
  zoom(e.deltaY < 0 ? 1.25 : 0.8);
}
function zoom(f) { view.s = Math.min(MAX_S, Math.max(MIN_S, view.s * f)); draw(); }

// ---------- the card ----------
const opts = (list, chosen) => list.map(([v, t]) => `<option value="${esc(v)}"${v === chosen ? ' selected' : ''}>${esc(t)}</option>`).join('');
let caveOptions = null, houseOptions = null;
function render() {
  if (!data) { root.innerHTML = '<p class="quiet">Loading their land…</p>'; return; }
  const ar = areas(data.plots);
  const cities = PLACES.filter((p) => p.city);
  caveOptions ||= allCaves().map((c) => [c.id, `${c.name}${c.size ? ` (${c.size})` : ''} · ${xz(c.place)}`]).sort((a, b) => a[1].localeCompare(b[1]));
  houseOptions ||= cityPlan().sale.map((h) => [h.id, `${h.id} · ${h.tier}`]);
  const wild = WILD_LANDS.filter((w) => !w.known).map((w) => [w.id, `${w.name || (w.kind === 'continent' ? 'Uncharted mini-continent' : 'Uncharted island')} · ${w.kind === 'continent' ? 'mini-continent' : 'island'} · ${xz(toWorld(w.px, w.py))}`]);
  root.innerHTML = `
    <p class="quiet">${data.name ? `${esc(data.name)} owns` : 'Owns'} ${plural(data.plots.length, 'plot')} in ${plural(ar.length, 'place')}, ${plural(data.caves.length, 'cave')}, ${plural(data.homes.length, 'city house', 'city houses')} and ${plural(data.isles.length, 'island or land', 'islands or lands')}. Whatever you take back or give, their game hears of it at once (a beam of light and a line saying what changed), and it is written in the Log. Given land is free; taken land is not paid back.</p>
    <div class="row land-tools">
      <button type="button" data-land-view="world"${view.mode === 'world' ? ' class="primary"' : ''}>World</button>
      <button type="button" data-land-view="close"${view.mode === 'close' ? ' class="primary"' : ''}>Close up</button>
      <button type="button" data-land-zoom="in" aria-label="Zoom in">+</button><button type="button" data-land-zoom="out" aria-label="Zoom out">−</button>
      <label class="land-check"><input type="checkbox" data-land-pick${view.pick ? ' checked' : ''}> Pick plots</label>
      <input data-land-goto placeholder="Go to X 1200 · Z −340" autocomplete="off" style="flex:0 1 190px"><button type="button" data-land-go>Go</button>
    </div>
    <div class="land-mapbox"><canvas class="land-map" height="${H}"></canvas></div>
    <p class="quiet" data-land-where></p>
    <p class="quiet">Gold: theirs (a small square shows what it is for; pale gold is rented from an Emperor). Grey: another player's. Blue edge: picked. ${view.mode === 'world' ? 'Tap a gold dot (their land) or any place to look closer.' : view.pick ? 'Tap or sweep across squares to pick or unpick them.' : 'Drag to move, wheel or +/− to zoom. Tick Pick plots to choose squares.'}</p>
    <div class="row" data-land-picks></div>

    <h3 style="margin-top:14px">Their land</h3>
    ${ar.length ? `<div class="tablewrap"><table><thead><tr><th>Where</th><th>Plots</th><th></th></tr></thead><tbody>${ar.map((a, i) => `<tr>
      <td>${esc(xz(a))}<br><span class="quiet">${esc(a.near)}${a.built ? ` · ${a.built} building pieces` : ''}${a.rented ? ` · ${a.rented} rented` : ''}</span></td>
      <td>${a.plots.length}</td>
      <td><div class="row"><button type="button" data-land-show="${i}">Show</button><button type="button" class="danger" data-land-take-area="${i}">Take back</button></div></td></tr>`).join('')}</tbody></table></div>
      <div class="row" style="margin-top:6px"><button type="button" class="danger" data-land-take-all>Take back all their plots</button></div>` : '<p class="quiet">No plots.</p>'}

    <div class="grid2" style="margin-top:12px">
      <div>
        <h3>Caves</h3>
        ${data.caves.map((c) => `<div class="row land-line"><span>${esc(c.name)}</span><button type="button" class="danger" data-land-take-cave="${esc(c.id)}">Take back</button></div>`).join('') || '<p class="quiet">No caves.</p>'}
        <div class="row" style="margin-top:6px"><select data-land-cave aria-label="A cave to give" style="flex:1 1 200px"><option value="">Give a cave…</option>${opts(caveOptions)}</select><button type="button" data-land-give-cave>Give</button></div>
      </div>
      <div>
        <h3>City houses</h3>
        ${data.homes.map((h) => `<div class="row land-line"><span>${esc(h.cityName)} · ${esc(h.house)}</span><button type="button" class="danger" data-land-take-home data-city="${esc(h.city)}" data-house="${esc(h.house)}">Take back</button></div>`).join('') || '<p class="quiet">No city houses.</p>'}
        <div class="row" style="margin-top:6px"><select data-land-city aria-label="City">${opts(cities.map((c) => [c.id, c.name]))}</select><select data-land-house aria-label="House" style="flex:1 1 140px"><option value="">House…</option>${opts(houseOptions)}</select><button type="button" data-land-give-home>Give</button></div>
      </div>
      <div>
        <h3>Islands and lands</h3>
        ${data.isles.map((q) => `<div class="row land-line"><span>${esc(q.name)} <span class="quiet">(${esc(q.kind)}, ${q.as === 'Emperor' ? 'its Emperor' : `founder, ${q.grant} free plots left`})</span></span><button type="button" class="danger" data-land-take-isle="${esc(q.id)}">Take back</button></div>`).join('') || '<p class="quiet">No islands, and no mini-continent founded.</p>'}
        <div class="row" style="margin-top:6px"><select data-land-isle aria-label="An island or land to give" style="flex:1 1 200px"><option value="">Give an island or land…</option>${opts(wild)}</select><input data-land-isle-name maxlength="24" placeholder="Name (if it is on no map yet)" style="flex:1 1 150px"><button type="button" data-land-give-isle>Give</button></div>
        <p class="quiet">An island makes them its Emperor (land there is free for them alone). A mini-continent makes them its founder, with free plots for a nation there.</p>
      </div>
    </div>`;
  const cv = canvas();
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', () => { drag = null; });
  cv.addEventListener('wheel', onWheel, { passive: false });
  drawPicks();
  requestAnimationFrame(draw);
}
// what the picked squares are, and what can be done with them
function drawPicks() {
  const box = root.querySelector('[data-land-picks]');
  if (!box) return;
  const theirs = [...picked].filter((k) => mine.has(k)).length, free = picked.size - theirs;
  box.innerHTML = picked.size ? `
    <span>${plural(picked.size, 'square')} picked${theirs && free ? ` (${theirs} theirs, ${free} free)` : ''}.</span>
    ${theirs ? `<button type="button" class="danger" data-land-take-picked>Take back ${plural(theirs, 'plot')}</button>` : ''}
    ${free ? `<select data-land-purpose aria-label="What the land is for">${opts(Object.entries(PURPOSES).map(([k, p]) => [k, p.name]), 'property')}</select><button type="button" class="primary" data-land-give-picked>Give ${plural(free, 'plot')}</button>` : ''}
    <button type="button" data-land-clear>Unpick all</button>` : '';
}

async function act(body, done, ask) {
  if (busy || (ask && !confirm(ask))) return;
  busy = true;
  try {
    const r = await board().call('api/admin/land', { id, ...body });
    take(r.land);
    board().say(done(r), true);
    board().changed?.();
  } catch (err) { board().say(err.message); } finally { busy = false; }
}
function take(land) {
  data = land;
  mine = new Set(land.plots.map((p) => key(p.ix, p.iz)));
  others = new Set(land.others.map(([ix, iz]) => key(ix, iz)));
  for (const k of [...picked]) if (others.has(k)) picked.delete(k);
  render();
}
root.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !data) return;
  const d = b.dataset, who = board().name();
  if (d.landView) { view.mode = d.landView; if (d.landView === 'close' && !view.cx && !view.cz && data.plots[0]) { const a = areas(data.plots)[0]; view.cx = a.x; view.cz = a.z; } render(); return; }
  if (d.landZoom) { if (view.mode === 'world') { view.mode = 'close'; render(); } else zoom(d.landZoom === 'in' ? 1.5 : 1 / 1.5); return; }
  if ('landGo' in d) { const p = readXZ(root.querySelector('[data-land-goto]').value); if (!p) return board().say('Type the X and Z to look at.'); lookAt(p.x, p.z, Math.max(view.s, 6)); return; }
  if (d.landShow != null) { const a = areas(data.plots)[Number(d.landShow)]; if (a) lookAt(a.x, a.z, 10); return; }
  if ('landClear' in d) { picked.clear(); drawPicks(); draw(); return; }
  if (d.landTakeArea != null) {
    const a = areas(data.plots)[Number(d.landTakeArea)];
    if (a) act({ act: 'take', kind: 'plots', plots: a.plots.map(({ ix, iz }) => ({ ix, iz })) }, (r) => `${who}: ${r.said}.`, `Take back these ${plural(a.plots.length, 'plot')} from ${who}? They don't get their coins back, and what is built there goes with the land.`);
    return;
  }
  if ('landTakeAll' in d) return act({ act: 'take', kind: 'plots', all: true }, (r) => `${who}: ${r.said}.`, `Take back ALL of ${who}'s plots (${data.plots.length})? They don't get their coins back.`);
  if ('landTakePicked' in d) {
    const list = [...picked].filter((k) => mine.has(k)).map((k) => { const [ix, iz] = k.split(',').map(Number); return { ix, iz }; });
    return act({ act: 'take', kind: 'plots', plots: list }, (r) => { for (const p of list) picked.delete(key(p.ix, p.iz)); return `${who}: ${r.said}.`; }, `Take back ${plural(list.length, 'plot')} from ${who}?`);
  }
  if ('landGivePicked' in d) {
    const list = [...picked].filter((k) => !mine.has(k)).map((k) => { const [ix, iz] = k.split(',').map(Number); return { ix, iz }; });
    const purpose = root.querySelector('[data-land-purpose]')?.value || 'property';
    return act({ act: 'give', kind: 'plots', plots: list, purpose }, (r) => { for (const p of list) picked.delete(key(p.ix, p.iz)); return `${who}: ${r.said}.`; });
  }
  if (d.landTakeCave) return act({ act: 'take', kind: 'cave', cave: d.landTakeCave }, (r) => `${who}: ${r.said}.`, `Take this cave back from ${who}?`);
  if ('landGiveCave' in d) { const cave = root.querySelector('[data-land-cave]').value; if (!cave) return board().say('Choose a cave.'); return act({ act: 'give', kind: 'cave', cave }, (r) => `${who}: ${r.said}.`); }
  if ('landTakeHome' in d) return act({ act: 'take', kind: 'home', city: d.city, house: d.house }, (r) => `${who}: ${r.said}.`, `Take this house back from ${who}?`);
  if ('landGiveHome' in d) {
    const city = root.querySelector('[data-land-city]').value, house = root.querySelector('[data-land-house]').value;
    if (!house) return board().say('Choose a house.');
    return act({ act: 'give', kind: 'home', city, house }, (r) => `${who}: ${r.said}.`);
  }
  if (d.landTakeIsle) return act({ act: 'take', kind: 'isle', isle: d.landTakeIsle }, (r) => `${who}: ${r.said}.`, `Take this land from ${who}? The plots they hold there stay theirs (take those on the map).`);
  if ('landGiveIsle' in d) {
    const isle = root.querySelector('[data-land-isle]').value;
    if (!isle) return board().say('Choose an island or a mini-continent.');
    return act({ act: 'give', kind: 'isle', isle, name: root.querySelector('[data-land-isle-name]').value }, (r) => `${who}: ${r.said}.`);
  }
});
root.addEventListener('change', (e) => {
  if (e.target.matches('[data-land-pick]')) { view.pick = e.target.checked; if (view.pick && view.mode === 'world') view.mode = 'close'; render(); }
});
root.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.matches('[data-land-goto]')) root.querySelector('[data-land-go]').click(); });

// The board drew a player's card: the Land card goes into its slot (kept as it was for the same
// player, loaded fresh for another one)
async function mount() {
  const slot = document.getElementById('land-slot');
  if (!slot) return;
  slot.appendChild(root);
  const want = board().openId();
  if (want === id && data) { requestAnimationFrame(draw); return; }
  id = want; data = null; picked.clear(); terrain = null; view.mode = 'world'; view.cx = 0; view.cz = 0; view.pick = false;
  render();
  try {
    const r = await board().call(`api/admin/land?id=${id}`);
    if (board().openId() === id) take(r.land);
  } catch (err) { root.innerHTML = `<p class="quiet">${esc(err.message)}</p>`; }
}
window.addEventListener('admin-card', mount);
document.addEventListener('toggle', (e) => { if (e.target.dataset?.fold === 'card-land' && e.target.open) requestAnimationFrame(draw); }, true);
window.addEventListener('resize', () => requestAnimationFrame(draw));
mount();
