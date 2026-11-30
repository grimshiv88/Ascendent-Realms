// Your bag, outside the game: what a shop pays for each thing (and selling it), and trade offers
// between you and your friends. The server makes every change; this page only asks and shows.
import { h, fill, act, number, ago, dayAndClock } from '../dom.js';
import { api, session } from '../api.js';
import { accountPage } from './gate.js';
import { address } from '../app.js';
import { ITEMS, evolvedName, stacksOf, bagSpaces, categoryOf, rankOf, RANKS } from '../../../js/data/items.mjs';
import { qualityName } from '../../../js/data/forging.mjs';
import { moneyWords, GOLD, SILVER } from '../../../js/data/money.mjs';
import { MAX_ITEMS } from '../../../js/data/trade.mjs';

const keyOf = (e) => e.uid || e.id;
// the bag as rows: the same things once with how many ("Mace ×2"), as in the game; worn gear on its own
const rowsOf = (items) => [...items.filter((e) => e.worn).map((e) => ({ key: keyOf(e), e, n: 1, all: [e] })), ...stacksOf(items.filter((e) => !e.worn))];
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

// How the bag is laid out: A to Z (the default), in groups by type, or dearest first. Kept in this browser.
const SORTS = [['name', 'A to Z'], ['type', 'By type'], ['value', 'Most valuable']];
const SORT_KEY = 'codex-bag-sort';
let sortBy = (() => { try { const v = localStorage.getItem(SORT_KEY); return SORTS.some(([k]) => k === v) ? v : 'name'; } catch { return 'name'; } })();
// the order the type groups come in
const CAT_ORDER = ['Weapon', 'Armour', 'Potion', 'Food & drink', 'Coating', 'Skill Stone', 'Mount', 'Boat', 'Seeds', 'Material'];
const CAT_LABEL = { Weapon: 'Weapons', Potion: 'Potions', Coating: 'Coatings', 'Skill Stone': 'Skill Stones', Mount: 'Mounts', Boat: 'Boats', Material: 'Materials' };
const catOf = (e) => (ITEMS[e.id] ? categoryOf(ITEMS[e.id]) : { cat: 'Material', sub: null });
const byName = (a, b) => nameOf(a.e).localeCompare(nameOf(b.e));
const SORTERS = {
  name: byName,
  type: (a, b) => CAT_ORDER.indexOf(catOf(a.e).cat) - CAT_ORDER.indexOf(catOf(b.e).cat) || byName(a, b),
  value: (a, b) => (b.e.price || 0) * b.n - (a.e.price || 0) * a.n || byName(a, b),
};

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
    const draft = new Map(); // what is in the offer being written: row key -> how many
    const said = h('p.said', { role: 'status' });
    const to = h('select', { name: 'to' });
    const added = coinsField('Coins you add'), asked = coinsField('Price you ask');

    // `n` of a row: a pile is sold in one go, a stack of gear one piece after another
    async function sell(row, n) {
      let earned = 0;
      if (row.e.uid) for (const e of row.all.slice(0, n)) { data = await api('site/sell', { id: e.id, uid: e.uid }); earned += data.earned; }
      else { data = await api('site/sell', { id: row.e.id, n }); earned = data.earned; }
      said.textContent = `Sold for ${moneyWords(earned)}.`;
      selling = null;
      draft.delete(row.key);
      draw();
    }
    async function send() {
      const items = rowsOf(data.items).filter((r) => draft.has(r.key)).flatMap((r) => (r.e.uid ? r.all.slice(0, draft.get(r.key)).map((e) => ({ id: e.id, uid: e.uid, n: 1 })) : [{ id: r.e.id, n: draft.get(r.key) }]));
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
    function offer({ key }) {
      if (draft.has(key)) draft.delete(key); else if (draft.size < MAX_ITEMS) draft.set(key, 1);
      draw();
    }
    const step = ({ key, n }, by) => () => { draft.set(key, Math.max(1, Math.min(n, draft.get(key) + by))); draw(); };

    // one thing in the bag as a card: its picture framed in its rank's colour, name, type, what a shop pays, and Sell / Offer
    function itemCard(row) {
      const { key, e, n } = row;
      const it = ITEMS[e.id] || {};
      const rank = RANKS[it ? rankOf(it, e.plus || 0) : 0];
      const { cat, sub } = catOf(e);
      const fixed = e.worn ? 'Worn now' : e.bound ? 'Bound to you: it can\'t be sold or given away' : null;
      return h('li.bag-card', { style: { '--rank': rank.color }, 'aria-label': nameOf(e) },
        h('span.bag-pic', { 'aria-hidden': 'true' }, it.icon || '◆', n > 1 ? h('span.bag-n', null, `×${number(n)}`) : null),
        h('div.bag-info', null,
          h('p.bag-name', null, nameOf(e)),
          h('p.bag-kind', null, h('span.bag-rank', null, rank.name), ` · ${sub || cat}`),
          h('p.bag-pays', null, fixed || h('span', null, 'Sells for ', h('strong', null, moneyWords(e.price)), n > 1 ? ' each' : ''))),
        fixed ? null : selling === key
          ? h('div.bag-acts', null, act(`Sell one · ${moneyWords(e.price)}`, () => sell(row, 1)),
            n > 1 ? act(`Sell all ${number(n)} · ${moneyWords(e.price * n)}`, () => sell(row, n)) : null,
            plain('Keep it', () => { selling = null; draw(); }))
          : h('div.bag-acts', null, plain('Sell', () => { selling = key; draw(); }, data.inWorld), plain(draft.has(key) ? 'In the offer' : 'Offer', () => offer(row))));
    }
    const grid = (rows) => h('ul.bag-grid', null, rows.map(itemCard));
    // the bag, sorted as chosen: worn gear first on its own, then the rest (in type groups when sorting by type)
    function bagList(rows) {
      if (!rows.length) return h('p.quiet', null, 'Your bag is empty.');
      const worn = rows.filter((r) => r.e.worn).sort(byName), rest = rows.filter((r) => !r.e.worn).sort(SORTERS[sortBy]);
      const groups = sortBy === 'type'
        ? CAT_ORDER.map((c) => [c, rest.filter((r) => catOf(r.e).cat === c)]).filter(([, rs]) => rs.length)
        : [[null, rest]];
      return [
        h('div.bag-sort', { role: 'group', 'aria-label': 'Sort your bag' }, h('span.quiet', null, 'Sort'),
          SORTS.map(([k, label]) => h('button.tab', { type: 'button', 'aria-pressed': String(sortBy === k), on: { click() {
            sortBy = k; try { localStorage.setItem(SORT_KEY, k); } catch { /* kept only on this page */ }
            draw();
          } } }, label))),
        worn.length ? [h('h3.bag-group', null, 'Worn now'), grid(worn)] : null,
        groups.map(([c, rs]) => [c || worn.length ? h('h3.bag-group', null, c ? CAT_LABEL[c] || c : 'In your bag', h('span.quiet', null, ` ${rs.length}`)) : null, grid(rs)]),
      ];
    }
    const chosenRow = (row) => h('li.item', null,
      h('span.item-icon', { 'aria-hidden': 'true' }, ITEMS[row.e.id].icon || '◆'),
      h('div.item-main', null, h('p.item-name', null, nameOf(row.e))),
      h('div.item-acts', null,
        row.n > 1 ? [plain('−', step(row, -1)), h('span.item-count', { 'aria-live': 'polite' }, `${number(draft.get(row.key))} of ${number(row.n)}`), plain('+', step(row, 1))] : null,
        plain('Remove', () => offer(row))));
    const offerRow = (what, note, ...buttons) => h('li.invite', null, h('div', null, h('p.invite-what', null, what), h('p.quiet', null, note)), h('div.invite-acts', null, buttons));
    const price = (o) => (o.ask ? `Price: ${moneyWords(o.ask)}` : 'A gift, with nothing asked in return');

    function draw() {
      if (gone) return;
      const rows = rowsOf(data.items), chosen = rows.filter((r) => draft.has(r.key));
      fill(el,
        h('p.purse', null, h('span', null, 'Purse: ', h('strong', null, moneyWords(data.coins))),
          h('span.quiet', null, `${bagSpaces(data.items.filter((e) => !e.worn))} of ${data.slots} bag spaces used`)),
        h('p', null, h('a.button.small.quiet', { href: address('orders') }, 'Orders: sell to the townsfolk, or ask for something')),
        data.inWorld ? h('p.notice', null, 'Your character is in the game right now, so selling and accepting wait until you leave it. You can still send offers.') : null,
        said,
        offers.incoming.length ? h('section', null, h('h2', null, 'Offers for you'), h('ul.invite-list', null, offers.incoming.map((o) => offerRow(
          `${o.with} offers you ${wordsOf(o)}`, `${price(o)}. Open until ${dayAndClock(o.until)}.`,
          act(o.ask ? `Accept and pay ${moneyWords(o.ask)}` : 'Accept', answer(o, 'accept')), act('Decline', answer(o, 'decline'), 'button.small.quiet'))))) : null,
        h('section', null, h('h2', null, 'Your bag'),
          bagList(rows)),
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
