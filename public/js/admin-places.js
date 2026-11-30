// The Admin Board's "Portals and Gates" list (admin.html, World tab): every portal and every Gate
// open now, with its coordinates in the same X / Z the players see under their minimap (coords.js).
// Copy a place, then in the game turn on the Teleport power and paste it into "Go to" on the map.
// Both lists sort by name, land (continent), rank, level or coordinates (Mohammed, 2026-11-30):
// click a column's heading, or pick from "Sort by"; click again (or the arrow) to flip the order.
// A portal's rank is the Gate rank whose monster levels cover the portal's level (RANK in rifts.mjs).
import { allPortals, portalLevel } from './data/portals.mjs';
import { riftsAround, riftName, RANK, RIFT_RANKS } from './data/rifts.mjs';
import { REGIONS, PLACES } from './data/world-layout.mjs';
import { xz } from './coords.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const land = Object.fromEntries(REGIONS.map((r) => [r.id, r.name]));
const townLand = Object.fromEntries(PLACES.map((p) => [p.id, land[p.region] || p.region]));
const mins = (ms) => (ms >= 3600000 ? `${Math.floor(ms / 3600000)} h ${Math.round((ms % 3600000) / 60000)} min` : `${Math.max(1, Math.round(ms / 60000))} min`);
const rankOf = (lv) => RIFT_RANKS.find((r) => RANK[r].lv[1] >= lv) || 'SSS';

// what each sort compares (ties fall back to the name)
const SORTS = {
  name: { label: 'Name', key: (r) => r.name },
  land: { label: 'Land', key: (r) => r.land },
  rank: { label: 'Rank', key: (r) => RIFT_RANKS.indexOf(r.rank) * 10000 + r.level },
  level: { label: 'Level', key: (r) => r.level },
  x: { label: 'Coordinates, west to east (X)', key: (r) => r.x },
  z: { label: 'Coordinates, north to south (Z)', key: (r) => r.z },
};
let sort = { by: 'name', down: false };
try { const s = JSON.parse(localStorage.getItem('admin-places-sort')); if (SORTS[s?.by]) sort = { by: s.by, down: !!s.down }; } catch { /* (no storage) */ }

function sorted(rows) {
  const k = SORTS[sort.by].key, dir = sort.down ? -1 : 1;
  return rows.slice().sort((a, b) => {
    const A = k(a), B = k(b);
    const c = typeof A === 'number' ? A - B : String(A).localeCompare(String(B));
    return (c || a.name.localeCompare(b.name)) * dir;
  });
}

const row = (r) => `<tr data-name="${esc(`${r.name} ${r.land} ${r.note} ${r.rank}-rank`.toLowerCase())}"><td>${esc(r.name)}</td><td>${esc(r.land)}</td>
  <td>${esc(r.rank)}</td><td>Lv ${r.level}+</td><td style="white-space:nowrap;font-variant-numeric:tabular-nums">${esc(xz(r))}</td>
  <td class="quiet">${esc(r.note)}</td><td><button type="button" data-copy="${esc(xz(r))}">Copy</button></td></tr>`;

let portals = null;
function draw() {
  if (!$('places')) return;
  portals ||= allPortals().map((p) => {
    const level = portalLevel(p);
    return { name: p.name, land: land[p.region] || p.region, rank: rankOf(level), level, x: p.x, z: p.z, note: p.private ? 'Castle only' : '' };
  });
  const now = Date.now();
  const gates = riftsAround(now).map((g) => ({ name: riftName(g), land: townLand[g.town] || '', rank: g.rank, level: g.level, x: g.x, z: g.z,
    note: `near ${g.townName} · breaks in ${mins(g.breaks - now)}` }));
  $('places').innerHTML = `<tr><th colspan="7">Gates open now (by the clock; one may already be closed)</th></tr>${sorted(gates).map(row).join('') || '<tr><td colspan="7" class="quiet">None open right now.</td></tr>'}
    <tr><th colspan="7">Portals (${portals.length})</th></tr>${sorted(portals).map(row).join('')}`;
  marks();
  filter();
}
// the arrow on the heading it is sorted by, and the "Sort by" controls
function marks() {
  const col = sort.by === 'z' ? 'x' : sort.by;
  for (const th of document.querySelectorAll('#places-head [data-sort]')) {
    const on = th.dataset.sort === col;
    th.setAttribute('aria-sort', on ? (sort.down ? 'descending' : 'ascending') : 'none');
    th.querySelector('i').textContent = on ? (sort.down ? ' ▼' : ' ▲') : '';
  }
  if ($('places-sort')) $('places-sort').value = sort.by;
  if ($('places-dir')) $('places-dir').textContent = sort.down ? '▼ High to low / Z to A' : '▲ Low to high / A to Z';
}
function setSort(by, down) {
  sort = { by, down };
  try { localStorage.setItem('admin-places-sort', JSON.stringify(sort)); } catch { /* (no storage) */ }
  draw();
}
function filter() {
  const q = ($('places-find')?.value || '').trim().toLowerCase();
  for (const tr of $('places').querySelectorAll('tr[data-name]')) tr.hidden = !!q && !tr.dataset.name.includes(q);
}
if ($('places-sort')) $('places-sort').innerHTML = Object.entries(SORTS).map(([k, s]) => `<option value="${k}">${esc(s.label)}</option>`).join('');
$('places-sort')?.addEventListener('change', (e) => setSort(e.target.value, sort.down));
$('places-dir')?.addEventListener('click', () => setSort(sort.by, !sort.down));
$('places-head')?.addEventListener('click', (e) => {
  const th = e.target.closest('[data-sort]');
  if (!th) return;
  // the Coordinates heading goes X (west to east), then Z (north to south), then back
  const by = th.dataset.sort === 'x' ? (sort.by === 'x' ? 'z' : 'x') : th.dataset.sort;
  setSort(by, by === sort.by ? !sort.down : by === 'z' ? sort.down : false);
});
$('places-find')?.addEventListener('input', filter);
$('places')?.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch { prompt('Copy this:', b.dataset.copy); }
  setTimeout(() => { b.textContent = 'Copy'; }, 1500);
});
draw();
setInterval(draw, 60000); // (Gates open and break by the clock)
