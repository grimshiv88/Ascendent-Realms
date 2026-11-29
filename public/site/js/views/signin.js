// Signing in with the game account (the same username or email and password as the game), with
// the second step for accounts that turned 2-step sign-in on, and the ban appeal for those who can't.
import { h, fill, form, field } from '../dom.js';
import { api, token, session } from '../api.js';
import { address } from '../app.js';

export default function signin(at) {
  const el = h('section.page.narrow');
  // only ever back to a page of this site
  const next = /^[a-z]+(\/[\w-]+)*$/.test(at.query.next || '') ? at.query.next : 'profile';
  const finish = async (r, remember) => {
    token.set(r.token, remember);
    await session.refresh();
    location.hash = `#/${next}`;
  };

  function password() {
    fill(el, 
      h('h1', null, 'Sign in'),
      h('p', null, 'Use your Ascendant Realms account: the same username or email and password as in the game.'),
      form('stack', [
        field('Username or email', { name: 'login', autocomplete: 'username', required: true, maxLength: 120, autocapitalize: 'none', spellcheck: false }),
        field('Password', { name: 'password', type: 'password', autocomplete: 'current-password', required: true, maxLength: 200 }),
        h('label.check', null, h('input', { type: 'checkbox', name: 'remember' }), ' Keep me signed in on this device'),
      ], {
        label: 'Sign in',
        async send(v) {
          const r = await api('signin', { login: v.login, password: v.password });
          if (r.twofa) code(r, !!v.remember); else await finish(r, !!v.remember);
        },
      }),
      h('p.quiet', null, 'No account yet, or forgot your password? Both are done in ', h('a', { href: '../' }, 'the game'), '.'),
      h('p.quiet', null, 'Is your account banned? ', h('a', { href: '#', on: { click(e) { e.preventDefault(); appeal(); } } }, 'Ask the Support Team to look at it again'), '.'),
    );
  }

  function code(step, remember) {
    let ticket = step.ticket;
    const byEmail = step.twofa === 'app' && h('button.link', {
      type: 'button',
      on: { async click() { try { const r = await api('signin/by-email', { ticket }); ticket = r.ticket; hint.textContent = `A code was sent to ${r.sentTo || 'your email'}.`; byEmail.remove(); } catch (e) { hint.textContent = e.message; } } },
    }, 'Send a code to my email instead');
    const hint = h('p', { role: 'status' }, step.twofa === 'app' ? 'Type the 6-digit code from your authenticator app.' : `A 6-digit code was sent to ${step.sentTo || 'your email'}. It works for 10 minutes.`);
    fill(el, 
      h('h1', null, 'One more step'), hint,
      form('stack', [field('Code', { name: 'code', inputMode: 'numeric', autocomplete: 'one-time-code', pattern: '[0-9 ]*', maxLength: 8, required: true })], {
        label: 'Finish signing in',
        send: async (v) => finish(await api('signin/code', { ticket, code: v.code }), remember),
      }),
      byEmail || null,
      h('p', null, h('button.link', { type: 'button', on: { click: password } }, 'Start again')),
    );
    el.querySelector('input')?.focus();
  }

  function appeal() {
    fill(el, 
      h('h1', null, 'Appeal a ban'),
      h('p', null, 'A banned account can\'t sign in, so give its username and password here with your message. The Support Team reads every appeal, and the answer comes to your account\'s email.'),
      form('stack', [
        field('Username or email', { name: 'login', autocomplete: 'username', required: true, maxLength: 120, autocapitalize: 'none', spellcheck: false }),
        field('Password', { name: 'password', type: 'password', autocomplete: 'current-password', required: true, maxLength: 200 }),
        field('Why should the ban be looked at again?', { name: 'text', rows: 6, required: true, maxLength: 2000 }),
      ], {
        label: 'Send the appeal',
        async send(v, f) {
          const r = await api('support/appeal', v);
          f.reset();
          return r.byEmail ? 'Your appeal is with the Support Team. The answer will come by email.' : 'Your appeal is with the Support Team. Your account has no confirmed email, so try signing in again in a day or two.';
        },
      }),
      h('p', null, h('button.link', { type: 'button', on: { click: password } }, 'Back to signing in')),
    );
  }

  if (session.me) fill(el, h('h1', null, 'You are signed in'), h('p', null, `Signed in as ${session.me.account.username}. `, h('a', { href: address('profile') }, 'Open your profile'), '.'));
  else password();
  return { el, account: true, title: () => 'Sign in' };
}
