// Choosing a server on the title screen, before signing up (see data/servers.mjs): the official
// servers by continent and region, a box for a friend's server code, and "Join any server".
// The choice can't be changed once the account is made.
import { grouped, fill, pickAny, cleanCode, continentOfZone, serverLine } from './data/servers.mjs';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// (the continent this device's clock says it is in: "Join any server" looks there first)
const myContinent = () => { try { return continentOfZone(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return null; } };

// load() -> { servers, mine }; onPick(server) when one is chosen; wanted: a code from the page's address
export function serverPicker({ panel, load, onPick, wanted = '' }) {
  const listEl = panel.querySelector('#server-list');
  const form = panel.querySelector('#server-code-form');
  const error = form.querySelector('.error');
  let servers = [], mine = '', chosen = null;

  // A server at another address is its own copy of the game: the player is taken there to sign up
  function pick(s) {
    const state = fill(s);
    if (!state.joinable) { error.textContent = `${s.name}: ${state.label.toLowerCase()}. Please choose another server.`; return; }
    if (s.code !== mine && s.url && new URL(s.url).origin !== location.origin) {
      error.textContent = `Opening ${s.name}...`;
      location.href = `${s.url}/?server=${encodeURIComponent(s.code)}`;
      return;
    }
    chosen = s;
    onPick(s);
  }
  function draw() {
    listEl.innerHTML = grouped(servers).map((c) => `<details class="server-group" open><summary>${esc(c.name)}</summary>${c.regions.map((r) => `
      <h3>${esc(r.region)}</h3>${r.servers.map((s) => {
    const state = fill(s);
    return `<button type="button" class="server-row" data-server="${esc(s.code)}"${state.joinable ? '' : ' disabled'}>
        <b>${esc(s.name)}</b><small>${esc(s.code)}</small><span class="server-fill ${state.id}">${state.label}</span></button>`;
  }).join('')}`).join('')}</details>`).join('') || '<p class="hint">No servers are listed right now. Please try again in a moment.</p>';
  }
  async function refresh() {
    error.textContent = '';
    listEl.innerHTML = '<p class="hint">Looking for servers...</p>';
    try { ({ servers, mine } = await load()); } catch (e) { servers = []; error.textContent = e.message; }
    draw();
    // (sent here by another server's list: that server is already chosen)
    const s = wanted && servers.find((x) => x.code === cleanCode(wanted));
    wanted = '';
    if (s && fill(s).joinable && s.code === mine) { chosen = s; onPick(s); return true; }
    return false;
  }
  listEl.addEventListener('click', (e) => {
    const b = e.target.closest('[data-server]');
    const s = b && servers.find((x) => x.code === b.dataset.server);
    if (s) pick(s);
  });
  panel.querySelector('#server-any').addEventListener('click', () => {
    const s = pickAny(servers, myContinent());
    if (s) pick(s); else error.textContent = 'No server is taking new players right now. Please try again later.';
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = cleanCode(new FormData(form).get('code'));
    const s = servers.find((x) => x.code === code);
    if (s) pick(s); else error.textContent = code ? 'No server has that code. Check it and try again.' : 'Type the server code first.';
  });
  return { refresh, chosen: () => chosen, line: serverLine };
}
