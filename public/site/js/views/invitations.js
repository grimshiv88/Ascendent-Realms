// Everything waiting for your answer: friend requests, challenges to a duel in the Colosseum,
// your Weekly Championship fight, and invitations to a party or a guild.
import { h, fill, act, form, field, ago, dayAndClock } from '../dom.js';
import { api, session } from '../api.js';
import { accountPage } from './gate.js';

export default function invitations() {
  return accountPage('Invitations', 'Sign in with your game account to see your friend requests, challenges and invitations.', () => {
    const el = h('div.invites', null, h('p.quiet', { role: 'status' }, 'Gathering what is waiting for you…'));
    let gone = false;

    const block = (title, rows, empty) => h('section.invite-block', null, h('h2', null, title), rows.length ? h('ul.invite-list', null, rows) : h('p.quiet', null, empty));
    const row = (what, note, ...buttons) => h('li.invite', null, h('div', null, h('p.invite-what', null, what), note && h('p.quiet', null, note)), h('div.invite-acts', null, buttons));
    // do it, then show the lists as they now stand and bring the count in the bar up to date
    const then = (path, body) => async () => { await api(path, body); await load(); session.refresh(); };

    async function load() {
      const [social, arena, groups] = await Promise.all([api('social?after=999999999'), api('arena'), api('groups')]);
      if (gone) return;
      const duels = arena.duels || [];
      const cup = arena.cup?.mine;
      fill(el, 
        block('Friend requests', (social.received || []).map((f) => row(`${f.name} wants to be your friend`, f.online ? 'In the realm now' : null,
          act('Accept', then('friends/respond', { name: f.name, accept: true })), act('Decline', then('friends/respond', { name: f.name, accept: false }), 'button.small.quiet'))),
        'No friend requests are waiting.'),

        block('Colosseum challenges', [
          ...duels.filter((d) => d.state === 'asked' && d.incoming).map((d) => row(`${d.foe.name} challenges you to a duel`, `Answer by ${dayAndClock(d.until)}. A Colosseum fight never costs a life.`,
            act('Accept', then('arena', { act: 'answer', id: d.id, accept: true })), act('Decline', then('arena', { act: 'answer', id: d.id, accept: false }), 'button.small.quiet'))),
          ...duels.filter((d) => d.state === 'accepted').map((d) => row(`Your duel with ${d.foe.name} is on`, `Come to the Colosseum in the game before ${dayAndClock(d.until)}. The fight starts when you are both there.`,
            h('a.button.small', { href: '../' }, 'Enter the realm'))),
          ...duels.filter((d) => d.state === 'asked' && !d.incoming).map((d) => row(`You challenged ${d.foe.name}`, `Waiting for an answer until ${dayAndClock(d.until)}.`,
            act('Take it back', then('arena', { act: 'answer', id: d.id, cancel: true }), 'button.small.quiet'))),
        ], 'No challenges are waiting.'),

        h('section.invite-block', null, h('h2', null, 'Challenge a player'),
          form('inline-form', [field('Username', { name: 'name', required: true, maxLength: 16, autocomplete: 'off', autocapitalize: 'none', spellcheck: false })], {
            label: 'Send the challenge',
            async send(v, f) { const r = await api('arena', { act: 'challenge', name: v.name }); f.reset(); await load(); return r.emailed ? 'Challenge sent. They are away, so they were told by email.' : 'Challenge sent.'; },
          })),

        h('section.invite-block', null, h('h2', null, 'Weekly Championship'),
          h('p', null, cup?.champion ? 'You are this week\'s champion. The No.1 medal shows by your name.'
            : cup?.out ? 'You are out of this week\'s championship.'
              : cup?.live && cup.at ? `Your next fight${cup.foe ? ` is against ${cup.foe}` : ''}: ${dayAndClock(cup.at)}. Be in the Colosseum when it starts.`
                : arena.cup?.drawn ? 'You are not in this week\'s championship.' : `This week's draw is made ${dayAndClock(arena.cup.drawAt)}. Enter at the Colosseum in the game.`),
          arena.champion ? h('p.quiet', null, `Reigning champion: ${arena.champion.name}`) : null),

        block('Parties and guilds', (groups.invites || []).map((i) => row(`${i.from} invites you to ${i.label}`, i.kind === 'guild' ? 'A guild' : 'A party',
          act('Join', then('groups', { action: 'respond', id: i.id, accept: true })), act('Decline', then('groups', { action: 'respond', id: i.id, accept: false }), 'button.small.quiet'))),
        'No invitations are waiting.'),
        h('p.quiet', null, `Looked at ${ago(Date.now())}. `, act('Look again', load, 'link')),
      );
    }
    load().catch((e) => { if (!gone) fill(el, h('p.bad', { role: 'alert' }, e.message)); });
    return { el, leave() { gone = true; } };
  });
}
