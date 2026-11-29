// The game's Terms and Privacy Policy, for an account that has not accepted them yet (an account
// made before they existed, or after they changed). Accepting here counts in the game too.
import { h } from '../dom.js';
import { api, session } from '../api.js';
import { TERMS, PRIVACY, TERMS_VERSION, TERMS_DATE } from '../../../js/data/terms.mjs';

// [heading, [paragraph, ...]]; a paragraph starting with "• " is a point in a list
function part(sections) {
  return sections.map(([heading, lines]) => {
    const out = [h('h3', null, heading)];
    let list = null;
    for (const line of lines) {
      if (line.startsWith('• ')) { if (!list) out.push(list = h('ul')); list.append(h('li', null, line.slice(2))); } else { list = null; out.push(h('p', null, line)); }
    }
    return out;
  });
}

export function termsAsk() {
  const note = h('p', { role: 'alert' });
  const accept = h('button.button', { type: 'button' }, 'I have read them and I accept');
  accept.addEventListener('click', async () => {
    accept.disabled = true;
    try { await api('terms', { version: TERMS_VERSION }); await session.refresh(); } catch (e) { note.textContent = e.message; accept.disabled = false; }
  });
  return h('div.terms', null,
    h('p', null, 'Before you use your account here, please read the game\'s Terms and Privacy Policy. Accepting them here also counts in the game.'),
    h('div.terms-text', { tabIndex: 0, role: 'region', 'aria-label': 'Terms and Privacy Policy' },
      h('h2', null, 'Terms and Regulations'), h('p.quiet', null, `Version ${TERMS_VERSION}, ${TERMS_DATE}`), part(TERMS),
      h('h2', null, 'Privacy Policy'), part(PRIVACY)),
    h('p.home-actions', null, accept, h('button.button.quiet', { type: 'button', on: { click: () => session.signOut() } }, 'Sign out')),
    note);
}
