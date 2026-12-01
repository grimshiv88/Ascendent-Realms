// The game's four policies, for an account that has not accepted them yet (an account made before
// they existed, or after they changed). One tick box accepts them all; each name opens its own page.
// Accepting here counts in the game too.
import { h } from '../dom.js';
import { api, session } from '../api.js';
import { address } from '../app.js';
import { DOCS, TERMS_VERSION, TERMS_DATE } from '../../../js/data/terms.mjs';

export function termsAsk() {
  const note = h('p', { role: 'alert' });
  const tick = h('input', { type: 'checkbox' });
  const accept = h('button.button', { type: 'button' }, 'Accept and continue');
  accept.addEventListener('click', async () => {
    if (!tick.checked) { note.textContent = 'Tick the box to accept the policies, or sign out.'; tick.focus(); return; }
    accept.disabled = true;
    try { await api('terms', { version: TERMS_VERSION }); await session.refresh(); } catch (e) { note.textContent = e.message; accept.disabled = false; }
  });
  const names = DOCS.flatMap((d, i) => [i ? (i === DOCS.length - 1 ? ' and ' : ', ') : '', h('a', { href: address('legal', [d.id]), target: '_blank', rel: 'noopener' }, d.title)]);
  return h('div.terms', null,
    h('p', null, `Before you use your account here, please read the game's policies (version ${TERMS_VERSION}, ${TERMS_DATE}). Accepting them here also counts in the game.`),
    h('label.terms-ok', null, tick, h('span', null, 'I have read and accept the ', ...names, '. If I am under 18, a parent or guardian agrees too.')),
    h('p.quiet', null, 'Each policy\'s name opens it in a new tab.'),
    h('p.home-actions', null, accept, h('button.button.quiet', { type: 'button', on: { click: () => session.signOut() } }, 'Sign out')),
    note);
}
