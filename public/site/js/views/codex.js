// The Codex pages: the search with its results, and one entry.
import { h, fill, number } from '../dom.js';
import { address, replaceAddress } from '../app.js';
import { CATEGORIES, ENTRIES, entry } from '../codex.js';
import { search } from '../search.js';

const PAGE = 60; // results shown at first, and added by "Show more"
const catOf = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

const rankChip = (rank) => rank && h('span.rank', { style: { '--rank': rank.colour } }, rank.name);
const row = (e, back) => h('li', null, h('a.result', { href: address('codex', [e.cat, e.id], back) },
  h('span.result-icon', { 'aria-hidden': 'true' }, e.icon),
  h('span.result-main', null, h('span.result-name', null, e.name), h('span.result-kind', null, e.kind, rankChip(e.rank))),
  h('span.result-text', null, e.text)));

// ---------- one entry ----------
function entryPage(e, query) {
  const cat = catOf[e.cat];
  const back = address('codex', [], query.q || query.in ? query : { in: e.cat });
  return h('article.entry', null,
    h('p.crumbs', null, h('a', { href: back }, query.q ? `Back to “${query.q}”` : `All ${cat.name.toLowerCase()}`)),
    h('header.entry-head', null,
      h('span.entry-icon', { 'aria-hidden': 'true' }, e.icon),
      h('div', null, h('h1', null, e.name), h('p.entry-kind', null, [cat.one, e.kind].filter((x, i, a) => a.indexOf(x) === i).join(', '), rankChip(e.rank)))),
    h('p.entry-text', null, e.text),
    e.more && h('p.entry-more', null, e.more),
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

function searchPage(query) {
  const f = { q: query.q || '', in: catOf[query.in] ? query.in : '', rank: query.rank || '', sort: ['best', 'name', 'rank'].includes(query.sort) ? query.sort : 'best' };
  let shown = PAGE;
  const input = h('input.plaque-input', { id: 'codex-q', type: 'search', value: f.q, placeholder: 'Search the Codex', autocomplete: 'off', spellcheck: false, maxLength: 60, 'aria-controls': 'results' });
  const tabs = h('div.tabs', { role: 'group', 'aria-label': 'Where to look' });
  const rankPick = h('select', { 'aria-label': 'Rank' });
  const sortPick = h('select', { 'aria-label': 'Order' }, [['best', 'Best match first'], ['name', 'By name'], ['rank', 'Highest rank first']].map(([v, t]) => h('option', { value: v, selected: v === f.sort }, t)));
  const count = h('p.result-count', { role: 'status' });
  const list = h('ol.results', { id: 'results' });
  const more = h('button.button.quiet', { type: 'button', hidden: true, on: { click() { shown += PAGE; results(); } } }, 'Show more');

  function results() {
    const everywhere = search(ENTRIES, f.q, { sort: f.sort });
    const here = f.in ? everywhere.filter((e) => e.cat === f.in) : everywhere;
    // the ranks found in this list, lowest first, for the rank picker
    const ranks = [...new Map(here.filter((e) => e.rank).sort((a, b) => a.rank.order - b.rank.order).map((e) => [e.rank.name, e.rank])).values()];
    if (!ranks.some((r) => r.name === f.rank)) f.rank = '';
    const found = f.rank ? here.filter((e) => e.rank?.name === f.rank) : here;

    fill(tabs, ...[{ id: '', name: 'Everything' }, ...CATEGORIES].map((c) => {
      const n = c.id ? everywhere.reduce((s, e) => s + (e.cat === c.id), 0) : everywhere.length;
      return h('button.tab', { type: 'button', disabled: !n && c.id !== f.in, 'aria-pressed': String(c.id === f.in), on: { click() { f.in = c.id; f.rank = ''; shown = PAGE; results(); } } }, c.name, h('span.tab-n', null, number(n)));
    }));
    fill(rankPick, h('option', { value: '' }, 'Any rank'), ...ranks.map((r) => h('option', { value: r.name, selected: r.name === f.rank }, r.name)));
    rankPick.hidden = !ranks.length;

    const back = { q: f.q, in: f.in };
    fill(list, ...found.slice(0, shown).map((e) => row(e, back)));
    more.hidden = found.length <= shown;
    count.textContent = found.length
      ? `${number(found.length)} ${found.length === 1 ? 'entry' : 'entries'}${f.q ? ` for “${f.q}”` : ''}${f.in ? ` in ${catOf[f.in].name}` : ''}`
      : f.q ? `Nothing in the Codex matches “${f.q}”${f.in ? ` in ${catOf[f.in].name}` : ''}. Try fewer letters, or look in Everything.` : 'Nothing here yet.';
    replaceAddress(address('codex', [], { q: f.q, in: f.in, rank: f.rank, sort: f.sort === 'best' ? '' : f.sort }));
  }
  input.addEventListener('input', () => { f.q = input.value.trim(); shown = PAGE; results(); });
  rankPick.addEventListener('change', () => { f.rank = rankPick.value; shown = PAGE; results(); });
  sortPick.addEventListener('change', () => { f.sort = sortPick.value; results(); });
  results();
  // typing starts at once on a page opened to search (not on phones, where it would pop the keyboard)
  if (window.matchMedia('(hover: hover) and (min-width: 700px)').matches) queueMicrotask(() => { input.focus(); input.setSelectionRange(input.value.length, input.value.length); });

  return h('section.search', null,
    h('h1.sr', null, 'Search the Codex'),
    h('form.plaque', { role: 'search', on: { submit: (e) => e.preventDefault() } }, h('label.sr', { for: 'codex-q' }, 'Search the Codex'), input),
    tabs,
    h('div.search-bar', null, count, h('div.search-picks', null, rankPick, sortPick)),
    list, more);
}
