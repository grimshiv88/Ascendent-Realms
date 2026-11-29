// Everything to keep an eye on, on one page: what is waiting for your answer, news from the realm's
// keepers, how your own offers went, and which friends are in the game now.
import { h, fill, ago, number } from '../dom.js';
import { api, session } from '../api.js';
import { accountPage } from './gate.js';
import { address } from '../app.js';
import { moneyWords } from '../../../js/data/money.mjs';
import { wordsOf, outcome } from './bag.js';
import { wanted, fate } from './orders.js';
import { MAKERS } from '../../../js/data/orders.mjs';

const AGAIN_MS = 30000; // how often the page looks again while it is open

export default function activity() {
  return accountPage('Activity', 'Sign in with your game account to see what is waiting for you.', () => {
    const el = h('div.activity', null, h('p.quiet', { role: 'status' }, 'Gathering what is waiting for you…'));
    let gone = false;
    const row = (href, what, note, fresh) => h('li', null, h(`a.thread${fresh ? '.unread' : ''}`, { href },
      h('span.thread-subject', null, what), note ? h('span.thread-meta', null, note) : null));

    async function load() {
      const [social, arena, groups, offers, orders, support, me] = await Promise.all([
        api('social?after=999999999'), api('arena'), api('groups'), api('site/offers'), api('site/orders').catch(() => null), api('support'), session.refresh()]);
      if (gone || !me) return;
      const inv = address('invitations');
      const duels = arena.duels || [];
      const waiting = [
        ...offers.incoming.map((o) => row(address('bag'), `${o.with} sent you a trade offer`, `${wordsOf(o)}${o.ask ? `, for ${moneyWords(o.ask)}` : ', as a gift'}`, true)),
        ...(social.received || []).map((f) => row(inv, `${f.name} wants to be your friend`, null, true)),
        ...duels.filter((d) => d.incoming).map((d) => row(inv, `${d.foe.name} challenges you to a duel`, 'In the Colosseum, where a fight never costs a life', true)),
        ...duels.filter((d) => d.state === 'accepted').map((d) => row(inv, `Your duel with ${d.foe.name} is on`, 'Come to the Colosseum in the game', true)),
        ...(groups.invites || []).map((i) => row(inv, `${i.from} invites you to ${i.label}`, i.kind === 'guild' ? 'A guild' : 'A party', true)),
        ...support.threads.filter((t) => t.unread).map((t) => row(address('support', [String(t.id)]), 'The Support Team answered you', t.subject, true)),
        ...(support.inbox || []).filter((t) => t.unread && t.from !== me.account.username).map((t) => row(address('support', [String(t.id)]), `${t.from} wrote to Support`, t.subject, true)),
      ];
      const friends = social.friends || [];
      const here = friends.filter((f) => f.online);
      const c = me.character;
      fill(el,
        social.announcement ? h('p.notice', null, h('strong', null, 'From the keepers of the realm: '), social.announcement.text) : null,
        h('section', null, h('h2', null, 'Waiting for you'),
          waiting.length ? h('ul.threads', null, waiting) : h('p.quiet', null, 'Nothing is waiting for you.')),
        orders ? h('section', null, h('h2', null, 'Orders'), h('ul.threads', null,
          orders.board.map((o) => row(address('orders'), `${o.from} asks the ${MAKERS[o.maker]}s for ${wanted(o)}`, `Pays ${moneyWords(o.pay)}${o.have ? '. You have it in your bag.' : ''}`, true)),
          row(address('orders'), `The townsfolk want ${orders.town.filter((o) => !o.done).length} things today`, 'They pay more than a shop does'),
          orders.mine.slice(0, 5).map((o) => (o.state === 'open' ? row(address('orders'), `Your order for ${wanted(o)} is waiting`, `${moneyWords(o.pay)} held`)
            : row(address('orders'), fate(o), ago(o.doneAt)))))) : null,
        offers.outgoing.length || offers.past.length ? h('section', null, h('h2', null, 'Your trades'), h('ul.threads', null,
          offers.outgoing.map((o) => row(address('bag'), `Your offer to ${o.with} is waiting`, wordsOf(o))),
          offers.past.slice(0, 6).map((o) => row(address('bag'), outcome(o), `${wordsOf(o)}, ${ago(o.doneAt)}`)))) : null,
        h('section', null, h('h2', null, 'Friends'),
          h('p', null, !friends.length ? 'You have no friends in the realm yet. Add some in the game.'
            : here.length ? `In the realm now: ${here.map((f) => f.name).join(', ')}.`
              : `None of your ${number(friends.length)} friends is in the realm right now.`),
          friends.length ? h('ul.threads', null, friends.map((f) => row(address('player', [f.name]), f.name, f.online ? 'In the realm now' : 'Open their page'))) : null,
          friends.length ? h('p', null, h('a', { href: address('chat') }, 'Open chat')) : null),
        c ? h('section', null, h('h2', null, 'Your character'),
          h('p', null, `${c.name}, level ${number(c.level)} ${c.rank}, carries ${moneyWords(c.coins)}.`),
          h('p', null, h('a', { href: address('profile') }, 'Open your profile'))) : null,
        h('p.quiet', null, `Looked at ${ago(Date.now())}. This page looks again every half minute.`),
      );
    }
    const again = () => { if (!document.hidden) load().catch(() => {}); };
    load().catch((e) => { if (!gone) fill(el, h('p', { role: 'alert' }, e.message)); });
    const timer = setInterval(again, AGAIN_MS);
    return { el, leave() { gone = true; clearInterval(timer); } };
  });
}
