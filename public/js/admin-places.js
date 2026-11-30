// The Admin Board's "Portals and Gates" list (admin.html, World tab): every portal and every Gate
// open now, with its coordinates in the same X / Z the players see under their minimap (coords.js).
// Copy a place, then in the game turn on the Teleport power and paste it into "Go to" on the map.
import { allPortals, portalLevel } from './data/portals.mjs';
import { riftsAround, riftName } from './data/rifts.mjs';
import { REGIONS } from './data/world-layout.mjs';
import { xz } from './coords.js';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const land = Object.fromEntries(REGIONS.map((r) => [r.id, r.name]));
const mins = (ms) => (ms >= 3600000 ? `${Math.floor(ms / 3600000)} h ${Math.round((ms % 3600000) / 60000)} min` : `${Math.max(1, Math.round(ms / 60000))} min`);

const row = (name, where, extra, p) => `<tr data-name="${esc(`${name} ${where}`.toLowerCase())}"><td>${esc(name)}</td><td>${esc(where)}</td><td>${esc(extra)}</td>
  <td style="white-space:nowrap;font-variant-numeric:tabular-nums">${esc(xz(p))}</td><td><button type="button" data-copy="${esc(xz(p))}">Copy</button></td></tr>`;

let portals = null;
function draw() {
  if (!$('places')) return;
  portals ||= allPortals().map((p) => row(p.name, land[p.region] || p.region, `${p.private ? 'Castle only · ' : ''}Lv ${portalLevel(p)}+`, p)).join('');
  const now = Date.now();
  const gates = riftsAround(now).map((g) => row(riftName(g), `near ${g.townName}`, `Lv ${g.level} · breaks in ${mins(g.breaks - now)}`, g)).join('');
  $('places').innerHTML = `<tr><th colspan="5">Gates open now (by the clock; one may already be closed)</th></tr>${gates || '<tr><td colspan="5" class="quiet">None open right now.</td></tr>'}
    <tr><th colspan="5">Portals (${allPortals().length})</th></tr>${portals}`;
  filter();
}
function filter() {
  const q = ($('places-find')?.value || '').trim().toLowerCase();
  for (const tr of $('places').querySelectorAll('tr[data-name]')) tr.hidden = !!q && !tr.dataset.name.includes(q);
}
$('places-find')?.addEventListener('input', filter);
$('places')?.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-copy]');
  if (!b) return;
  try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = 'Copied'; } catch { prompt('Copy this:', b.dataset.copy); }
  setTimeout(() => { b.textContent = 'Copy'; }, 1500);
});
draw();
setInterval(draw, 60000); // (Gates open and break by the clock)
