// The front page, built like a game's official site: a picture from the game behind the name, the latest
// news, the races to choose from, the lands, the Codex search, the highest in the realm, pictures, and
// what your account can do here.
import { h, fill, number } from '../dom.js';
import { api } from '../api.js';
import { address } from '../app.js';
import { icon } from '../icons.js';
import { NEWS, LANDS, GALLERY, shot } from '../news.js';
import { watchTrailer } from './trailer.js';
import { crest, newsCard } from '../parts.js';
import { insideHtml } from '../../../js/data/inside.mjs';

function hero(counts) {
  // a still from the game behind the name (the trailer itself opens from "Watch the trailer"): one
  // picture costs far less than a film playing under the page
  const back = h('div.hero-back', { 'aria-hidden': 'true' }, h('img.hero-film', { src: shot('emperors-castle'), alt: '', decoding: 'async', fetchPriority: 'high' }));
  const el = h('section.hero', null, back,
    h('div.hero-in', null,
      h('p.eyebrow', null, 'An open-world adventure · Played in your browser'),
      h('h1.hero-title', null, 'Ascendant Realms'),
      h('p.hero-line', null, 'Be born into a living realm. Learn a trade, take up a blade, build a name, and rise until the whole server knows it.'),
      h('div.hero-acts', null,
        h('a.button.big', { href: '../' }, 'Play free now'),
        h('button.button.big.ghost', { type: 'button', on: { click: watchTrailer } }, icon('play'), 'Watch the trailer'))),
    h('dl.hero-facts', null, counts.map(([n, label]) => h('div', null, h('dt', null, label), h('dd', null, n)))));
  return { el };
}

const head = (kicker, title, more) => h('header.band-head', null,
  h('div', null, h('p.eyebrow', null, kicker), h('h2', null, title)),
  more && h('a.more-link', { href: more[0] }, more[1], icon('arrow')));

export default function home() {
  const counts = [['…', 'Races'], ['…', 'Classes'], ['…', 'Codex entries'], ['12', 'Lands to explore']];
  const top = hero(counts);
  const facts = top.el.querySelectorAll('.hero-facts dd');

  // the Codex: a search box and a tile for each kind of thing in it
  const q = h('input.search-input', { id: 'q', type: 'search', name: 'q', placeholder: 'Search weapons, skills, races, places…', autocomplete: 'off', spellcheck: false, maxLength: 60 });
  const search = h('form.searchbar.big', { role: 'search', on: { submit(e) { e.preventDefault(); location.hash = address('codex', [], { q: q.value.trim() }); } } },
    icon('search', 'ic searchbar-ic'), h('label.sr', { for: 'q' }, 'Search the Codex'), q, h('button.button', { type: 'submit' }, 'Search'));
  const tiles = h('ul.tiles', { 'aria-busy': 'true' });
  import('../codex.js').then(({ CATEGORIES, ENTRIES, countIn }) => {
    fill(tiles, ...CATEGORIES.map((c) => h('li', null, h('a.tile', { href: address('codex', [], { in: c.id }) },
      icon(c.id, 'ic tile-ic'), h('span.tile-name', null, c.name), h('span.tile-n', null, number(countIn(c.id)))))));
    tiles.removeAttribute('aria-busy');
    facts[2].textContent = number(ENTRIES.length);
  }).catch(() => fill(tiles, h('li.quiet', null, 'The Codex didn\'t load. Check your connection and reload the page.')));

  // the races, player and monster side by side
  const races = h('div.race-sides');
  import('../../../js/data/game-data.mjs').then(({ RACES, CLASSES }) => {
    const side = (which, title, text) => h('div.race-side', null, h('h3', null, title), h('p.quiet', null, text),
      h('ul.race-row', null, Object.entries(RACES).filter(([, r]) => r.side === which).map(([id, r]) => h('li', null,
        h('a.race-chip', { href: address('world', [], { race: id }) }, crest(r), h('span', null, r.name))))));
    fill(races, side('player', 'Player races', 'Walk the cities, own land, join a nation.'), side('monster', 'Monster races', 'Rise from the wild cities and dens, and grow into something greater.'));
    facts[0].textContent = number(Object.keys(RACES).length);
    facts[1].textContent = number(Object.values(CLASSES).filter((c) => !c.hidden).length);
  }).catch(() => {});

  // the highest characters in the realm (only when the game's server answers)
  const ladder = h('section.band.ladder-band', { hidden: true });
  api('top').then(async ({ players }) => {
    if (!players?.length) return;
    const { RACES, CLASSES, rankFor } = await import('../../../js/data/game-data.mjs');
    fill(ladder, h('div.wrap', null, head('The ranking', 'Highest in the realm'),
      h('ol.ladder', null, players.map((p, i) => h('li', { className: i < 3 ? `top-${i + 1}` : '' },
        h('span.ladder-place', null, String(i + 1)),
        h('span.ladder-who', null, h('span.ladder-name', null, p.name),
          h('span.ladder-what', null, [RACES[p.race]?.name, CLASSES[p.cls]?.name, rankFor(p.level)].filter(Boolean).join(' · '))),
        h('span.ladder-level', null, h('small', null, 'Level '), number(p.level)))))));
    ladder.hidden = false;
  }).catch(() => {});

  const [lead, ...rest] = NEWS;
  const el = h('div.home', null,
    top.el,
    h('section.band', null, h('div.wrap', null, head('Latest', 'News from the realm', ['#/news', 'All news']),
      h('div.news-grid', null, newsCard(lead, true), rest.slice(0, 2).map((n) => newsCard(n))))),
    h('section.band.band-dark', null, h('div.wrap', null, head('Choose who you are', 'Eleven races, two sides', ['#/world', 'Explore the world']), races)),
    h('section.band', null, h('div.wrap', null, head('The world', 'A realm at real scale', ['#/world', 'All the lands']),
      h('ul.land-grid', null, LANDS.map((l) => h('li.land', null,
        h('img', { src: shot(l.pic, true), alt: '', loading: 'lazy', decoding: 'async', width: 640, height: 360 }),
        h('div.land-text', null, h('h3', null, l.name), h('p', null, l.text))))))),
    h('section.band.band-codex', null, h('div.wrap', null, head('The Codex', 'Everything a traveller can learn', ['#/codex', 'Open the Codex']),
      search, tiles)),
    ladder,
    h('section.band', null, h('div.wrap', null, h('p.eyebrow', null, 'No magic'), h('h2', null, 'How a body works'), h('div', { innerHTML: insideHtml() }))),
    h('section.band', null, h('div.wrap', null, h('p.eyebrow', null, 'At sea'), h('h2', null, 'Luxury ships'),
      h('p', null, 'Three modern motor yachts, the fastest things on the open sea. ', h('a', { href: address('ships') }, 'See inside them, how big they are and how fast they go'), '.'))),
    h('section.band', null, h('div.wrap', null, head('Media', 'Pictures from the realm', ['#/media', 'See the gallery']),
      h('ul.strip', null, GALLERY.slice(0, 4).map(([pic, caption]) => h('li', null, h('a', { href: address('media', [], { pic }) },
        h('img', { src: shot(pic, true), alt: caption, loading: 'lazy', decoding: 'async', width: 640, height: 360 }))))))),
    h('section.band.band-dark', null, h('div.wrap.split', null,
      h('div', null, h('p.eyebrow', null, 'Your account'), h('h2', null, 'Your realm, in your pocket'),
        h('p', null, 'Sign in with your game account to see your achievements, chat with friends, sell from your bag, take orders from the town and write to the Support Team, all from your phone.'),
        h('p.hero-acts', null, h('a.button', { href: address('signin') }, 'Sign in'), h('a.button.ghost', { href: '../' }, 'Make an account in the game'))),
      h('ul.perks', null, [['Achievements', 'Every one you have earned, and what is left.'], ['Friends and chat', 'Talk with friends while you are away.'], ['Bag and orders', 'Sell, trade with friends and fill orders.'], ['Support', 'Write to the team and read the answer here.']]
        .map(([t, d]) => h('li', null, h('strong', null, t), h('span', null, d)))))),
  );
  return { el, title: () => 'Official site' };
}
