// Choosing a server on the title screen, before signing up (see data/servers.mjs): "Join any server",
// or a friend's server by its code. The choice can't be changed once the account is made.
import { fill, pickAny, cleanCode, continentOfZone, serverLine } from './data/servers.mjs';

// (the continent this device's clock says it is in: "Join any server" looks there first)
const myContinent = () => { try { return continentOfZone(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return null; } };

// load() -> { servers, mine }; onPick(server) when one is chosen; wanted: a code from the page's address
export function serverPicker({ panel, load, onPick, wanted = '' }) {
  const form = panel.querySelector('#server-code-form');
  const error = panel.querySelector('#server-error');
  const any = panel.querySelector('#server-any');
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
  // The panel opens: the list is read again (how full each server is changes)
  async function refresh() {
    error.textContent = '';
    form.classList.add('hidden');
    any.disabled = true;
    try { ({ servers, mine } = await load()); } catch (e) { servers = []; error.textContent = e.message; }
    any.disabled = false;
    // (sent here by another server: that server is already chosen)
    const s = wanted && servers.find((x) => x.code === cleanCode(wanted));
    wanted = '';
    if (s && fill(s).joinable && s.code === mine) pick(s);
  }
  any.addEventListener('click', () => {
    const s = pickAny(servers, myContinent());
    if (s) pick(s); else error.textContent = 'No server is taking new players right now. Please try again later.';
  });
  panel.querySelector('#server-code-open').addEventListener('click', () => {
    form.classList.toggle('hidden');
    form.querySelector('input').focus();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = cleanCode(new FormData(form).get('code'));
    const s = servers.find((x) => x.code === code);
    if (s) pick(s); else error.textContent = code ? 'No server has that code. Check it and try again.' : 'Type the server code first.';
  });
  return { refresh, chosen: () => chosen, line: serverLine };
}
