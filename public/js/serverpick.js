// Choosing a server on the title screen, before signing up (see data/servers.mjs): first Male or
// Female (men and women play on separate servers), then "Join any server" (one for that gender), or a
// friend's server by its code. Neither can be changed once the account is made.
import { fill, pickAny, cleanCode, continentOfZone, serverLine, genderBlock, whoFor } from './data/servers.mjs';

// (the continent this device's clock says it is in: "Join any server" looks there first)
const myContinent = () => { try { return continentOfZone(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch { return null; } };

// load() -> { servers, mine }; onPick(server) when one is chosen; wanted: a code from the page's address
export function serverPicker({ panel, load, onPick, wanted = '', wantedGender = '' }) {
  const form = panel.querySelector('#server-code-form');
  const error = panel.querySelector('#server-error');
  const any = panel.querySelector('#server-any');
  const genderBox = panel.querySelector('#server-gender');
  let servers = [], mine = '', chosen = null;
  // the gender ticked (null until one is): asked before any server is chosen
  const gender = () => genderBox.querySelector('input:checked')?.value || null;
  const needGender = () => {
    if (gender()) return false;
    error.textContent = 'First choose Male or Female.';
    genderBox.classList.add('need');
    genderBox.querySelector('input').focus();
    return true;
  };
  genderBox.addEventListener('change', () => { genderBox.classList.remove('need'); error.textContent = ''; });

  // A server at another address is its own copy of the game: the player is taken there to sign up
  function pick(s) {
    const blocked = genderBlock(s, gender());
    if (blocked) { error.textContent = blocked; return; }
    const state = fill(s);
    if (!state.joinable) { error.textContent = `${s.name}: ${state.label.toLowerCase()}. Please choose another server.`; return; }
    if (s.code !== mine && s.url && new URL(s.url).origin !== location.origin) {
      error.textContent = `Opening ${s.name}...`;
      location.href = `${s.url}/?server=${encodeURIComponent(s.code)}&gender=${gender()}`;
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
    // (the gender ticked on the other server comes along)
    if (wantedGender) { const box = genderBox.querySelector(`input[value="${wantedGender}"]`); if (box) box.checked = true; wantedGender = ''; }
    if (s && fill(s).joinable && s.code === mine) pick(s);
  }
  any.addEventListener('click', () => {
    if (needGender()) return;
    const s = pickAny(servers, myContinent(), gender());
    if (s) pick(s); else error.textContent = `No ${whoFor(gender()) === 'women' ? "women's" : "men's"} server is taking new players right now. Please try again later.`;
  });
  panel.querySelector('#server-code-open').addEventListener('click', () => {
    form.classList.toggle('hidden');
    form.querySelector('input').focus();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (needGender()) return;
    const code = cleanCode(new FormData(form).get('code'));
    let s = servers.find((x) => x.code === code);
    // (a private Realm is not in the list: asked for by its code)
    if (!s && code) { try { s = (await load(code)).servers.find((x) => x.code === code); } catch { /* not found */ } }
    if (s) pick(s); else error.textContent = code ? 'No server has that code. Check it and try again.' : 'Type the server code first.';
  });
  return { refresh, chosen: () => chosen, gender, line: serverLine };
}
