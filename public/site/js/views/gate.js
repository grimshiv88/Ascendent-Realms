// Pages about your own account: they show once the site knows who is signed in, and ask you to
// sign in when nobody is.
import { h } from '../dom.js';
import { session } from '../api.js';
import { address } from '../app.js';
import { termsAsk } from './terms.js';

// `draw(me)` builds the page for the signed-in account and may return { el, leave }.
// `needsGame` pages can't be used by an account the game itself won't let in yet.
export function accountPage(title, why, draw, { needsGame = true } = {}) {
  const el = h('section.page');
  let leave = null;
  const me = session.me;
  if (!session.ready) el.append(h('h1', null, title), h('p.quiet', { role: 'status' }, 'Looking for your sign-in…'));
  else if (!me) {
    el.append(h('h1', null, title), h('p', null, why),
      h('p', null, h('a.button', { href: address('signin', [], { next: location.hash.replace(/^#\/?/, '') }) }, 'Sign in')));
  } else if (needsGame && me.needsTerms) {
    el.append(h('h1', null, title), termsAsk());
  } else if (needsGame && me.limited) {
    el.append(h('h1', null, title), h('p', null, me.limited), h('p', null, 'Open the game to sort this out, or ', h('a', { href: address('support') }, 'write to the Support Team'), '.'));
  } else {
    const page = draw(me);
    el.append(h('h1', null, title), page.el || page);
    leave = page.leave || null;
  }
  // `account` tells the site to draw the page again when someone signs in or out
  return { el, leave: () => leave?.(), account: true, title: () => title };
}
