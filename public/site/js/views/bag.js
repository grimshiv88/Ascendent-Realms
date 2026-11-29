// Your bag, outside the game: what a shop pays for each thing (and selling it), and trade offers
// between you and your friends. The server makes every change; this page only asks and shows.
import { h, fill, act, number, ago, dayAndClock } from '../dom.js';
import { api, session } from '../api.js';
import { accountPage } from './gate.js';
import { address } from '../app.js';
import { ITEMS, evolvedName } from '../../../js/data/items.mjs';
import { qualityName } from '../../../js/data/forging.mjs';
import { moneyWords, GOLD, SILVER } from '../../../js/data/money.mjs';
import { MAX_ITEMS } from '../../../js/data/trade.mjs';

const keyOf = (e) => e.uid || e.id;
export const nameOf = (e) => { const it = ITEMS[e.id]; return it ? `${qualityName(evolvedName(it, e.plus || 0), e.q)}${e.plus ? ` +${e.plus}` : ''}` : 'Something unknown'; };
// "3 Iron Ore, Iron Sword +2, 10 Copper"
export const wordsOf = (o) => [...o.items.map((e) => (e.n > 1 ? `${number(e.n)} ${nameOf(e)}` : nameOf(e))), o.coins ? moneyWords(o.coins) : null].filter(Boolean).join(', ');
// how an answered offer reads to the one looking at it
export function outcome(o) {
  if (o.state === 'accepted') return o.mine ? `${o.with} accepted your offer` : `You accepted ${o.with}'s offer`;
  if (o.state === 'declined') return o.mine ? `${o.with} declined your offer` : `You declined ${o.with}'s offer`;
  if (o.state === 'cancelled') return o.mine ? `You took back your offer to ${o.with}` : `${o.with} took back an offer`;
  return o.mine ? `Your offer to ${o.with} fell through` : `${o.with}'s offer fell through`;
}

const plain = (label, click, disabled) => h('button.button.small.quiet', { type: 'button', disabled, on: { click } }, label);

// A sum of money typed as Gold, Silver and Copper
export function coinsField(label) {
  const boxes = [['Gold', GOLD], ['Silver', SILVER], ['Copper', 1]].map(([name, worth]) => ({
    name, worth, input: h('input', { type: 'text', inputMode: 'numeric', pattern: '[0-9]*', maxLength: 6, placeholder: '0', autocomplete: 'off', 'aria-label': `${label}, ${name}` }),
  }));
  return {
    el: h('fieldset.coins', null, h('legend.field-label', null, label), boxes.map((b) => h('label.coin', null, b.input, h('span', null, b.name)))),
    value: () => boxes.reduce((n, b) => n + (parseInt(b.input.value, 10) || 0) * b.worth, 0),
    clear() { for (const b of boxes) b.input.value = ''; },
  };
}

export default function bag() {
  return accountPage('Bag', 'Sign in with your game account to sell from your bag and trade with your friends.', () => {
    const el = h('div.bag', null, h('p.quiet', { role: 'status' }, 'Opening your bag…'));
    let gone = false, data = null, offers = null, friends = [], selling = null;
    const draft = new Map(); // what is in the offer being written: bag key -> how many
    const said = h('p.said', { role: 'status' });
    const to = h('select', { name: 'to' });
    const added = coinsField('Coins you add'), asked = coinsField('Price you ask');

    async function sell(e, n) {
      data = await api('site/sell', e.uid ? { id: e.id, uid: e.uid } : { id: e.id, n });
      said.textContent = `Sold for ${moneyWords(data.earned)}.`;
      selling = null;
      draft.delete(keyOf(e));
      draw();
    }
    async function send() {
      const items = data.items.filter((e) => draft.has(keyOf(e))).map((e) => (e.uid ? { id: e.id, uid: e.uid, n: 1 } : { id: e.id, n: draft.get(e.id) }));
      offers = await api('site/offers', { action: 'send', to: to.value, items, coins: added.value(), ask: asked.value() });
      said.textContent = `Your offer is on its way to ${to.value}.`;
      draft.clear(); added.clear(); asked.clear();
      draw();
    }
    const answer = (o, action) => async () => {
      offers = await api('site/offers', { action, id: o.id });
      said.textContent = offers.lapsed || (action === 'accept' ? `Done. ${wordsOf(o)} from ${o.with} is in your bag.` : '');
      if (action === 'accept') data = await api('site/bag');
      draw();
      session.refresh();
    };
    function offer(e) {
      const key = keyOf(e);
      if (draft.has(key)) draft.delete(key); else if (draft.size < MAX_ITEMS) draft.set(key, 1);
      draw();
    }
    const step = (e, by) => () => { draft.set(e.id, Math.max(1, Math.min(e.n, draft.get(e.id) + by))); draw(); };

    function itemRow(e) {
      const key = keyOf(e);
      const fixed = e.worn ? 'You are wearing it' : e.bound ? 'It can\'t be sold or given away' : null;
      return h('li.item', null,
        h('span.item-icon', { 'aria-hidden': 'true' }, ITEMS[e.id].icon || '◆'),
        h('div.item-main', null,
          h('p.item-name', null, nameOf(e), e.n > 1 ? h('span.item-n', null, ` ×${number(e.n)}`) : null),
          h('p.quiet', null, fixed || `A shop pays ${moneyWords(e.price)}${e.n > 1 ? ' each' : ''}`)),
        fixed ? null : selling === key
          ? h('div.item-acts', null, act(`Sell one for ${moneyWords(e.price)}`, () => sell(e, 1)),
            e.n > 1 ? act(`Sell all ${number(e.n)} for ${moneyWords(e.price * e.n)}`, () => sell(e, e.n)) : null,
            plain('Keep it', () => { selling = null; draw(); }))
          : h('div.item-acts', null, plain('Sell', () => { selling = key; draw(); }, data.inWorld), plain(draft.has(key) ? 'In the offer' : 'Offer', () => offer(e))));
    }
    const chosenRow = (e) => h('li.item', null,
      h('span.item-icon', { 'aria-hidden': 'true' }, ITEMS[e.id].icon || '◆'),
      h('div.item-main', null, h('p.item-name', null, nameOf(e))),
      h('div.item-acts', null,
        e.n > 1 ? [plain('−', step(e, -1)), h('span.item-count', { 'aria-live': 'polite' }, `${number(draft.get(e.id))} of ${number(e.n)}`), plain('+', step(e, 1))] : null,
        plain('Remove', () => offer(e))));
    const offerRow = (what, note, ...buttons) => h('li.invite', null, h('div', null, h('p.invite-what', null, what), h('p.quiet', null, note)), h('div.invite-acts', null, buttons));
    const price = (o) => (o.ask ? `Price: ${moneyWords(o.ask)}` : 'A gift, with nothing asked in return');

    function draw() {
      if (gone) return;
      const chosen = data.items.filter((e) => draft.has(keyOf(e)));
      fill(el,
        h('p.purse', null, h('span', null, 'Purse: ', h('strong', null, moneyWords(data.coins))),
          h('span.quiet', null, `${data.items.filter((e) => !e.worn).length} of ${data.slots} bag spaces used`)),
        h('p', null, h('a.button.small.quiet', { href: address('orders') }, 'Orders: sell to the townsfolk, or ask for something')),
        data.inWorld ? h('p.notice', null, 'Your character is in the game right now, so selling and accepting wait until you leave it. You can still send offers.') : null,
        said,
        offers.incoming.length ? h('section', null, h('h2', null, 'Offers for you'), h('ul.invite-list', null, offers.incoming.map((o) => offerRow(
          `${o.with} offers you ${wordsOf(o)}`, `${price(o)}. Open until ${dayAndClock(o.until)}.`,
          act(o.ask ? `Accept and pay ${moneyWords(o.ask)}` : 'Accept', answer(o, 'accept')), act('Decline', answer(o, 'decline'), 'button.small.quiet'))))) : null,
        h('section', null, h('h2', null, 'Your bag'),
          data.items.length ? h('ul.items', null, data.items.map(itemRow)) : h('p.quiet', null, 'Your bag is empty.')),
        h('section', null, h('h2', null, 'Offer to a friend'),
          friends.length ? [
            chosen.length ? h('ul.items', null, chosen.map(chosenRow)) : h('p.quiet', null, 'Tap Offer on anything in your bag to put it here. You can also send coins alone.'),
            h('div.stack', null, h('label.field', null, h('span.field-label', null, 'Friend'), to), added.el, asked.el),
            h('div.form-end', null, act('Send the offer', send, 'button')),
            h('p.quiet', null, 'Nothing leaves your bag until your friend accepts. Then everything moves at once.'),
          ] : h('p.quiet', null, 'Offers go to your friends. Add friends in the game, then come back here.')),
        offers.outgoing.length || offers.past.length ? h('section', null, h('h2', null, 'Your offers'), h('ul.invite-list', null,
          offers.outgoing.map((o) => offerRow(`You offered ${o.with} ${wordsOf(o)}`, `${price(o)}. Waiting for an answer until ${dayAndClock(o.until)}.`,
            act('Take it back', answer(o, 'cancel'), 'button.small.quiet'))),
          offers.past.map((o) => offerRow(outcome(o), `${wordsOf(o)}, ${ago(o.doneAt)}`)))) : null,
      );
    }

    Promise.all([api('site/bag'), api('site/offers'), api('social?after=999999999')]).then(([b, o, s]) => {
      data = b; offers = o; friends = s.friends || [];
      fill(to, ...friends.map((f) => h('option', { value: f.name }, f.name)));
      draw();
    }).catch((e) => { if (!gone) fill(el, h('p', { role: 'alert' }, e.message)); });
    return { el, leave() { gone = true; } };
  });
}
