// Messages to the Support Team. A player sees their own conversations; the team (the game's owner,
// and anyone the owner lets answer) also sees everyone's, in an inbox.
import { h, fill, form, field, ago, dayAndClock } from '../dom.js';
import { api, session } from '../api.js';
import { accountPage } from './gate.js';
import { address } from '../app.js';
import { TOPICS, STATES, MAX_SUBJECT, MAX_TEXT } from '../../../js/data/support.mjs';

export default function support(at) {
  let state = at;
  let redraw = () => {};
  const page = accountPage('Support', 'Sign in with your game account to write to the Support Team and read their answers.', () => {
    const el = h('div.support');
    let gone = false;
    const fail = (e) => { if (!gone) fill(el, h('p.bad', { role: 'alert' }, e.message), h('p', null, h('a', { href: address('support') }, 'Back to your messages'))); };

    const item = (t, team) => h('li', null, h(`a.thread${t.unread ? '.unread' : ''}`, { href: address('support', [String(t.id)]) },
      h('span.thread-subject', null, t.subject, t.unread ? h('span.count', null, 'New') : null),
      h('span.thread-meta', null, [team && t.from, TOPICS[t.topic], team && t.state === 'open' ? 'Waiting for you' : STATES[t.state], ago(t.updatedAt)].filter(Boolean).join(', '))));

    async function list() {
      const r = await api('support');
      if (gone) return;
      fill(el, 
        r.team ? h('section', null, h('h2', null, 'Inbox'),
          r.inbox.length ? h('ul.threads', null, r.inbox.map((t) => item(t, true))) : h('p.quiet', null, 'No player has written yet.')) : null,
        h('section', null, h('h2', null, r.team ? 'Your own messages' : 'Your messages'),
          r.threads.length ? h('ul.threads', null, r.threads.map((t) => item(t, false))) : h('p.quiet', null, 'You haven\'t written to the Support Team yet.'),
          h('p', null, h('a.button', { href: address('support', ['new']) }, 'Write to the Support Team'))),
      );
    }

    function compose() {
      fill(el, 
        h('p.crumbs', null, h('a', { href: address('support') }, 'Back to your messages')),
        h('h2', null, 'Write to the Support Team'),
        h('p', null, 'Say what happened and where, as plainly as you can. The team answers here, and you are told by email when they do.'),
        form('stack', [
          field('What is it about?', { name: 'topic', required: true, options: Object.entries(TOPICS) }),
          field('Title', { name: 'subject', required: true, maxLength: MAX_SUBJECT }),
          field('Your message', { name: 'text', rows: 8, required: true, maxLength: MAX_TEXT }),
        ], { label: 'Send', async send(v) { const r = await api('support/new', v); location.hash = address('support', [String(r.id)]); } }),
      );
    }

    function thread(r) {
      const t = r.thread;
      const send = (path, body) => async () => { thread(await api(path, body)); session.refresh(); };
      const closeButton = h('button.button.small.quiet', { type: 'button' }, t.state === 'closed' ? 'Open it again' : 'Close this conversation');
      closeButton.addEventListener('click', () => send('support/close', { id: t.id, reopen: t.state === 'closed' })().catch(fail));
      fill(el, 
        h('p.crumbs', null, h('a', { href: address('support') }, t.own ? 'Back to your messages' : 'Back to the inbox')),
        h('h2', null, t.subject),
        h('p.quiet', null, [!t.own && `From ${t.from}`, TOPICS[t.topic], STATES[t.state], `started ${dayAndClock(t.createdAt)}`].filter(Boolean).join(', ')),
        h('ol.letters', null, r.messages.map((m) => h(`li.letter${m.team ? '.team' : ''}`, null,
          h('p.letter-who', null, m.from, h('time', null, dayAndClock(m.at))), h('p.letter-text', null, m.text)))),
        t.state === 'closed' ? h('p.quiet', null, 'This conversation is closed.')
          : form('stack', [field(t.own ? 'Write back' : 'Answer as the Support Team', { name: 'text', rows: 5, required: true, maxLength: MAX_TEXT })],
            { label: 'Send', send: (v) => send('support/reply', { id: t.id, text: v.text })() }),
        // either side may close it; only the team opens it again
        t.state !== 'closed' || !t.own ? h('p', null, closeButton) : null,
      );
    }

    redraw = () => {
      const [which] = state.parts;
      if (which === 'new') compose();
      else if (which) api(`support/thread?id=${encodeURIComponent(which)}`).then((r) => { if (!gone) { thread(r); session.refresh(); } }).catch(fail);
      else list().catch(fail);
    };
    redraw();
    return { el, leave() { gone = true; } };
  }, { needsGame: false });
  return { ...page, update(next) { state = next; redraw(); window.scrollTo(0, 0); } };
}
