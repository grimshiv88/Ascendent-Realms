// The Codex pages: the search with its results, and one entry.
import { h, fill, number } from '../dom.js';
import { address, replaceAddress } from '../app.js';
import { CATEGORIES, ENTRIES, entry, itemEntry } from '../codex.js';
import { search, SORTS } from '../search.js';
import { ITEMS, EFFECTS, weaponProfile } from '../../../js/data/items.mjs';
import { moneyWords } from '../../../js/data/money.mjs';
import { icon } from '../icons.js';

const PAGE = 60; // results shown at first, and added by "Show more"
const catOf = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

const rankChip = (rank) => rank && h('span.rank', { style: { '--rank': rank.colour } }, rank.name);
const row = (e, back) => h('li', null, h('a.result', { href: address('codex', [e.cat, e.id], back), style: e.rank ? { '--rank': e.rank.colour } : null },
  h('span.result-icon', { 'aria-hidden': 'true' }, e.icon),
  h('span.result-main', null, h('span.result-name', null, e.name), h('span.result-kind', null, e.kind, rankChip(e.rank))),
  h('span.result-text', null, e.text)));

// ---------- the item itself, turning, and how it handles ----------
// (the turning model and three.js load only when an item's page opens: see ../viewer.js)
const meter = (label, value, max, text) => h('div.stat', null,
  h('span.stat-name', null, label),
  h('span.stat-bar', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': value, 'aria-label': label }, h('span.stat-fill', { style: { '--v': `${Math.max(0, Math.min(1, value / max)) * 100}%` } })),
  h('span.stat-value', null, text));
function handling(it) {
  const p = weaponProfile(it);
  if (!p) return null;
  const effect = p.effect && EFFECTS[p.effect.id];
  return h('section.handling', null, h('h2', null, 'How it handles'),
    meter('Attack power', p.power, 170, number(p.power)),
    meter('Sharpness', p.sharpness, 100, p.sharpness ? `${p.sharpness} / 100` : p.edge),
    meter('Speed', p.perSecond || 0, 3.2, p.perSecond ? `${p.perSecond} ${p.range ? 'shots' : 'swings'} a second` : '—'),
    p.range ? meter('Range', p.range, 60, `${p.range} m`) : meter('Reach', p.reach, 3, `${p.reach} m${p.hits > 1 ? `, up to ${p.hits} foes a swing` : ''}`),
    meter('Weight', p.weight, 3, `${p.weight} kg`),
    meter('Chopping', p.chop, 4, `${p.chop}× on trees`),
    h('dl.facts', null, h('dt', null, 'Edge'), h('dd', null, p.edge), h('dt', null, 'Balance'), h('dd', null, p.balance),
      effect ? [h('dt', null, 'On a hit'), h('dd', null, `${Math.round(p.effect.chance * 100)}% chance: ${effect.name}`)] : null));
}
function showcase(id, it) {
  const spot = h('div.viewer-spot', { 'aria-busy': 'true' }, h('span.viewer-wait', { 'aria-hidden': 'true' }, it.icon || ''));
  import('../viewer.js').then(({ itemViewer }) => {
    const v = itemViewer(id, it.name);
    if (v) fill(spot, v); else spot.classList.add('viewer-none');
    spot.removeAttribute('aria-busy');
  }).catch(() => { spot.classList.add('viewer-none'); spot.removeAttribute('aria-busy'); });
  return h('div.showcase', null, spot, handling(it));
}

// ---------- one entry ----------
// one ingredient: a link to its own page where the Codex has one
function part(id, n) {
  const e = itemEntry(id), it = ITEMS[id];
  const name = [h('span', { 'aria-hidden': 'true' }, it?.icon || ''), ' ', it?.name || id];
  return [n ? h('span.part-n', null, `${number(n)} ×`) : null, e ? h('a', { href: address('codex', [e.cat, e.id]) }, name) : h('span', null, name)];
}
// "How it is made": every way the game has of making this thing, with what each one takes
const making = (e) => (e.makes.length ? h('section.making', null, h('h2', null, 'How it is made'),
  e.makes.map((w) => h('div.way', null, h('h3', null, w.title),
    w.needs ? h('ul.parts', null, w.needs.map(([id, n]) => h('li', null, part(id, n))), w.coins ? h('li', null, h('span.part-n', null, 'and'), h('span', null, moneyWords(w.coins))) : null) : null,
    w.pairs ? h('ul.parts.pairs', null, w.pairs.map(([a, b]) => h('li', null, part(a), h('span.part-n', null, a === b ? '× 2' : '+'), a === b ? null : part(b)))) : null,
    h('p.quiet', null, w.note)))) : null);

function entryPage(e, query) {
  const cat = catOf[e.cat];
  const back = address('codex', [], query.q || query.in ? query : { in: e.cat });
  return h('article.entry', null,
    h('p.crumbs', null, h('a', { href: back }, query.q ? `Back to “${query.q}”` : `All ${cat.name.toLowerCase()}`)),
    h('header.entry-head', null,
      h('span.entry-icon', { 'aria-hidden': 'true' }, e.icon),
      h('div', null, h('h1', null, e.name), h('p.entry-kind', null, [cat.one, e.kind].filter((x, i, a) => a.indexOf(x) === i).join(', '), rankChip(e.rank)))),
    h('p.entry-text', null, e.text),
    ['weapons', 'armour', 'items'].includes(e.cat) && ITEMS[e.id] ? showcase(e.id, ITEMS[e.id]) : null,
    e.more && h('p.entry-more', null, e.more),
    making(e),
    e.facts.length ? h('dl.facts', null, e.facts.map(([k, v]) => [h('dt', null, k), h('dd', null, String(v))])) : null,
    e.links.map(([label, keys]) => h('section.entry-links', null, h('h2', null, label),
      h('ul.link-list', null, keys.map(entry).filter(Boolean).map((x) => h('li', null, h('a', { href: address('codex', [x.cat, x.id]) }, h('span', { 'aria-hidden': 'true' }, x.icon), ' ', x.name)))))),
  );
}

// ---------- the search ----------
export default function codex(at) {
  const el = h('div.codex');
  let state = at;
  const draw = () => {
    const { parts, query } = state;
    if (parts.length) {
      const e = entry(parts.slice(0, 2).join('/'));
      fill(el, e ? entryPage(e, query) : h('section.page', null, h('h1', null, 'No such entry'), h('p', null, 'The Codex has no page by that name. ', h('a', { href: address('codex') }, 'Search the Codex'), '.')));
      return;
    }
    fill(el, searchPage(query));
  };
  draw();
  return {
    el,
    update(next) { state = next; draw(); window.scrollTo(0, 0); },
    title: () => (state.parts.length ? entry(state.parts.slice(0, 2).join('/'))?.name : state.query.q ? `“${state.query.q}”` : catOf[state.query.in]?.name) || 'Codex',
  };
}

// the orders a list can be put in: [id, name, what the list must have for it to be offered]
const ORDERS = [
  ['', 'Rank, then A to Z'], ['best', 'Best match first'], ['name', 'A to Z'], ['rank-low', 'Lowest rank first', 'rank'], ['rank', 'Highest rank first', 'rank'],
  ['type', 'By type'], ['level', 'Lowest level first', 'level'], ['price', 'Cheapest first', 'price'], ['price-high', 'Dearest first', 'price'],
];
// a filter: its name shown on the pill, and the native list behind it (best on phones)
function pick(label) {
  const select = h('select.pill-select', { 'aria-label': label });
  const shown = h('span.pill-value');
  const el = h('label.pill-pick', null, h('span.pill-label', null, label), shown, select);
  const show = () => { shown.textContent = select.selectedOptions[0]?.textContent || ''; el.classList.toggle('on', !!select.value && label !== 'Order'); };
  select.addEventListener('change', show);
  return { el, select, show };
}
const options = (p, any, values, chosen) => { fill(p.select, h('option', { value: '' }, any), ...values.map((v) => h('option', { value: v, selected: v === chosen }, v))); p.show(); return p; };

function searchPage(query) {
  // `more` holds the section's own filters, such as "How you get it" for items or "Land" for places
  const f = { q: query.q || '', in: catOf[query.in] ? query.in : '', rank: query.rank || '', type: query.type || '', more: {}, sort: SORTS[query.sort] || query.sort === 'best' ? query.sort : '' };
  for (const [k, v] of Object.entries(query)) if (k.startsWith('f.')) f.more[k.slice(2)] = v;
  let shown = PAGE;
  const input = h('input.search-input', { id: 'codex-q', type: 'search', value: f.q, placeholder: 'Search weapons, skills, races, places…', autocomplete: 'off', spellcheck: false, maxLength: 60, 'aria-controls': 'results' });
  const wipe = h('button.search-wipe', { type: 'button', 'aria-label': 'Clear the search', hidden: !f.q, on: { click() { input.value = ''; f.q = ''; wipe.hidden = true; shown = PAGE; results(); input.focus(); } } }, icon('close'));
  const tabs = h('div.pills', { role: 'group', 'aria-label': 'Where to look' });
  const typePick = pick('Type'), rankPick = pick('Rank'), sortPick = pick('Order');
  const morePicks = h('span.more-picks');
  const chosen = h('div.chosen', { 'aria-label': 'Filters in use' });
  const count = h('p.result-count', { role: 'status' });
  const list = h('ol.results', { id: 'results' });
  const more = h('button.button.quiet', { type: 'button', hidden: true, on: { click() { shown += PAGE; results(); } } }, 'Show more');

  function results() {
    // with nothing typed a list reads best in order: by rank where things have one, then by name
    const sort = f.sort === 'best' && !f.q ? '' : f.sort;
    const everywhere = search(ENTRIES, f.q, { sort: sort || (f.q ? 'best' : 'rank-low') });
    const here = f.in ? everywhere.filter((e) => e.cat === f.in) : everywhere;
    // each filter offers what the list holds, and a choice the list no longer holds is dropped
    const types = f.in ? [...new Set(here.map((e) => e.kind))].sort() : [];
    const ranks = [...new Map(here.filter((e) => e.rank).sort((a, b) => a.rank.order - b.rank.order).map((e) => [e.rank.name, e.rank])).values()].map((r) => r.name);
    const facets = {};
    if (f.in) for (const e of here) for (const [k, values] of Object.entries(e.facets)) for (const v of values) (facets[k] ||= new Set()).add(v);
    if (!types.includes(f.type)) f.type = '';
    if (!ranks.includes(f.rank)) f.rank = '';
    for (const k of Object.keys(f.more)) if (!facets[k]?.has(f.more[k])) delete f.more[k];
    const found = here.filter((e) => (!f.type || e.kind === f.type) && (!f.rank || e.rank?.name === f.rank) && Object.entries(f.more).every(([k, v]) => e.facets[k]?.includes(v)));

    fill(tabs, ...[{ id: '', name: 'Everything' }, ...CATEGORIES].map((c) => {
      const n = c.id ? everywhere.reduce((s, e) => s + (e.cat === c.id), 0) : everywhere.length;
      return h('button.pill', { type: 'button', disabled: !n && c.id !== f.in, 'aria-pressed': String(c.id === f.in), on: { click() { f.in = c.id; f.rank = ''; f.type = ''; f.more = {}; shown = PAGE; results(); } } },
        c.id ? icon(c.id) : null, c.name, h('span.pill-n', null, number(n)));
    }));
    options(typePick, 'Any', types, f.type);
    typePick.el.hidden = types.length < 2;
    options(rankPick, 'Any', ranks, f.rank);
    rankPick.el.hidden = !ranks.length;
    fill(morePicks, ...Object.entries(facets).filter(([, set]) => set.size > 1).map(([k, set]) => {
      const p = options(pick(k), 'Any', [...set].sort(), f.more[k]);
      p.select.addEventListener('change', () => { if (p.select.value) f.more[k] = p.select.value; else delete f.more[k]; shown = PAGE; results(); });
      return p.el;
    }));
    // what is picked shows as chips: press one to drop it, or Clear all
    const picked = [['Type', f.type, () => { f.type = ''; }], ['Rank', f.rank, () => { f.rank = ''; }], ...Object.entries(f.more).map(([k, v]) => [k, v, () => { delete f.more[k]; }])].filter(([, v]) => v);
    fill(chosen, picked.length ? [
      ...picked.map(([k, v, drop]) => h('button.chip', { type: 'button', 'aria-label': `Remove ${k}: ${v}`, on: { click() { drop(); shown = PAGE; results(); } } }, h('span.quiet', null, `${k}:`), ` ${v}`, icon('close'))),
      h('button.link.chip-clear', { type: 'button', on: { click() { f.rank = ''; f.type = ''; f.more = {}; shown = PAGE; results(); } } }, 'Clear all'),
    ] : null);
    chosen.hidden = !picked.length;
    const has = { rank: ranks.length, level: here.some((e) => e.level != null), price: here.some((e) => e.price != null) };
    fill(sortPick.select, ...ORDERS.filter(([id, , needs]) => (id === 'best' ? f.q : id === '' ? !f.q : !needs || has[needs]))
      .map(([id, name]) => h('option', { value: id, selected: id === sort }, id === '' && !has.rank ? 'A to Z' : name)));
    sortPick.show();

    const back = { q: f.q, in: f.in };
    fill(list, ...found.slice(0, shown).map((e) => row(e, back)));
    more.hidden = found.length <= shown;
    count.textContent = found.length
      ? `${number(found.length)} ${found.length === 1 ? 'entry' : 'entries'}${f.q ? ` for “${f.q}”` : ''}${f.in ? ` in ${catOf[f.in].name}` : ''}`
      : f.q ? `Nothing in the Codex matches “${f.q}”${f.in ? ` in ${catOf[f.in].name}` : ''}. Try fewer letters, or look in Everything.` : 'Nothing matches these filters.';
    replaceAddress(address('codex', [], { q: f.q, in: f.in, type: f.type, rank: f.rank, ...Object.fromEntries(Object.entries(f.more).map(([k, v]) => [`f.${k}`, v])), sort: f.sort }));
  }
  input.addEventListener('input', () => { f.q = input.value.trim(); wipe.hidden = !input.value; shown = PAGE; results(); });
  typePick.select.addEventListener('change', () => { f.type = typePick.select.value; shown = PAGE; results(); });
  rankPick.select.addEventListener('change', () => { f.rank = rankPick.select.value; shown = PAGE; results(); });
  sortPick.select.addEventListener('change', () => { f.sort = sortPick.select.value; results(); });
  results();
  // typing starts at once on a page opened to search (not on phones, where it would pop the keyboard)
  if (window.matchMedia('(hover: hover) and (min-width: 700px)').matches) queueMicrotask(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); });

  return h('section.search', null,
    h('header.codex-head', null,
      h('p.eyebrow', null, 'The Codex'), h('h1', null, 'Search the realm'),
      h('form.searchbar', { role: 'search', on: { submit: (e) => e.preventDefault() } }, icon('search', 'ic searchbar-ic'), h('label.sr', { for: 'codex-q' }, 'Search the Codex'), input, wipe)),
    tabs,
    h('div.filterbar', null,
      h('div.filter-picks', null, icon('filter', 'ic filter-ic'), typePick.el, rankPick.el, morePicks),
      h('div.filter-end', null, sortPick.el)),
    chosen,
    count,
    list, more);
}
