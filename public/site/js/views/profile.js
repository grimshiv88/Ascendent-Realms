// Your profile: your character as it stands, your Colosseum record, and your achievements.
import { h, fill, number, day } from '../dom.js';
import { session } from '../api.js';
import { accountPage } from './gate.js';
import { address } from '../app.js';
import { ACHIEVEMENTS, GROUPS, progressOf } from '../../../js/data/achievements.mjs';
import { RACES, CLASSES, STAT_NAMES, MAIN_STATS } from '../../../js/data/game-data.mjs';
import { moneyWords } from '../../../js/data/money.mjs';

const figure = (n, label) => h('div.figure', null, h('span.figure-n', null, n), h('span.figure-label', null, label));

function character(c) {
  if (!c) return h('section.sheet', null, h('h2', null, 'No character yet'), h('p', null, 'Your account has no living character. ', h('a', { href: '../' }, 'Enter the realm'), ' to be born into it.'));
  const share = c.expNext ? Math.min(1, c.exp / c.expNext) : 0;
  return h('section.sheet', null,
    h('div.sheet-head', null,
      h('div', null, h('h2', null, c.name), h('p.sheet-what', null, [RACES[c.race]?.name, CLASSES[c.cls]?.name].filter(Boolean).join(', '), c.elements.length ? `, ${c.elements.join(' and ')}` : '')),
      h('div.sheet-level', null, h('span.figure-n', null, number(c.level)), h('span.figure-label', null, c.rank))),
    h('div.bar', { role: 'progressbar', 'aria-label': 'Experience to the next level', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(share * 100) }, h('span', { style: { '--share': String(share) } })),
    h('p.quiet', null, `${number(c.exp)} of ${number(c.expNext)} EXP to level ${number(c.level + 1)}`),
    h('dl.stats', null, MAIN_STATS.filter((k) => c.stats[k] != null).map((k) => h('div', null, h('dt', null, STAT_NAMES[k]), h('dd', null, number(c.stats[k]))))),
    h('p', null, 'Purse: ', h('strong', null, moneyWords(c.coins))),
    c.titles.length ? h('p', null, 'Titles: ', c.titles.join(', ')) : null);
}

function achievements(me) {
  const earned = me.earned || {};
  const have = ACHIEVEMENTS.filter((a) => earned[a.id]).length;
  return h('section.achievements', null,
    h('h2', null, 'Achievements'),
    h('p', null, `${have} of ${ACHIEVEMENTS.length} earned. They stay with your account, whatever becomes of your character.`),
    GROUPS.map((g) => h('section.achievement-group', null, h('h3', null, g.name),
      h('ul.achievement-list', null, ACHIEVEMENTS.filter((a) => a.group === g.id).map((a) => {
        const p = progressOf(a, me.facts);
        const done = !!earned[a.id];
        return h(`li.achievement${done ? '.earned' : ''}`, null,
          h('span.achievement-mark', { 'aria-hidden': 'true' }, done ? '✦' : '✧'),
          h('div', null,
            h('p.achievement-name', null, a.name),
            h('p.achievement-text', null, a.text),
            done ? h('p.achievement-when', null, `Earned ${day(earned[a.id])}`)
              : a.goal > 1 ? h('p.achievement-when', null, `${number(p.have)} of ${number(a.goal)}`, h('span.bar.thin', { 'aria-hidden': 'true' }, h('span', { style: { '--share': String(p.share) } }))) : null));
      })))));
}

const sheet = (me) => [
  h('p.quiet', null, `${me.account.username}, in the realm since ${day(me.account.joined)}`,
    me.account.adminBoard ? [' · ', h('a', { href: '../admin.html' }, 'Admin Board')] : null),
  h('p.home-actions', null, h('a.button.small.quiet', { href: address('invitations') }, 'Invitations'), h('a.button.small.quiet', { href: address('support') }, 'Support Team'),
    h('button.button.small.quiet', { type: 'button', on: { click: () => session.signOut() } }, 'Sign out')),
  character(me.character),
  h('section.record', null, h('h2', null, 'Colosseum'),
    h('div.figures', null, figure(number(me.record.wins), 'Duels won'), figure(number(me.record.losses), 'Duels lost'), figure(number(me.record.cups), 'Championships')),
    h('p', null, h('a', { href: address('invitations') }, 'See your challenges'))),
  achievements(me),
];

export default function profile() {
  return accountPage('Profile', 'Sign in with your game account to see your character and your achievements.', (me) => {
    const el = h('div.profile', null, sheet(me));
    let gone = false;
    // what is known is shown at once, then brought up to date
    session.refresh().then((fresh) => { if (!gone && fresh && !fresh.limited) fill(el, ...sheet(fresh).flat()); });
    return { el, leave() { gone = true; } };
  });
}
