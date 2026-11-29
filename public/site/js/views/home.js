// The front page: the trailer, the search box, the catalogue of everything in the Codex, and the
// highest characters in the realm.
import { h, fill, number } from '../dom.js';
import { api } from '../api.js';
import { address } from '../app.js';

const still = window.matchMedia('(prefers-reduced-motion: reduce)');

function trailer() {
  const video = h('video.trailer-film', {
    src: 'media/trailer.mp4', poster: 'media/trailer-poster.jpg', muted: true, loop: true, playsInline: true, preload: 'metadata',
    'aria-label': 'The Ascendant Realms trailer. It has no sound.',
  });
  const toggle = h('button.trailer-toggle', { type: 'button', on: { click: () => (video.paused ? video.play().catch(() => {}) : video.pause()) } });
  const full = h('button.trailer-toggle', { type: 'button', on: { click: () => (video.requestFullscreen || video.webkitEnterFullscreen)?.call(video) } }, 'Full screen');
  const label = () => { toggle.textContent = video.paused ? 'Play the trailer' : 'Pause'; };
  video.addEventListener('play', label);
  video.addEventListener('pause', label);
  label();
  // it plays by itself (silently) unless the visitor asked their device for less motion
  if (!still.matches) video.play().catch(() => {});
  return { el: h('div.trailer', null, video, h('div.trailer-controls', null, toggle, full)), stop: () => video.pause() };
}

export default function home() {
  const film = trailer();
  const q = h('input.plaque-input', { id: 'q', type: 'search', name: 'q', placeholder: 'A weapon, a skill, a creature, a place…', autocomplete: 'off', spellcheck: false, maxLength: 60 });
  const search = h('form.plaque', { role: 'search', on: { submit(e) { e.preventDefault(); location.hash = address('codex', [], { q: q.value.trim() }); } } },
    h('label.sr', { for: 'q' }, 'Search the Codex'), q, h('button.plaque-go', { type: 'submit' }, 'Search'));
  const index = h('ol.catalogue', { 'aria-busy': 'true' });
  const total = h('p.catalogue-total');
  const top = h('section.home-top', { hidden: true });

  // the catalogue: every kind of thing in the Codex with how many there are
  import('../codex.js').then(({ CATEGORIES, ENTRIES, countIn }) => {
    fill(index, ...CATEGORIES.map((c) => h('li', null,
      h('a', { href: address('codex', [], { in: c.id }) }, h('span.catalogue-name', null, c.name), h('span.catalogue-dots', { 'aria-hidden': 'true' }), h('span.catalogue-n', null, number(countIn(c.id)))))));
    index.removeAttribute('aria-busy');
    total.textContent = `${number(ENTRIES.length)} entries, read straight from the game's own rules.`;
  }).catch(() => { fill(index, h('li.quiet', null, 'The catalogue didn\'t load. Check your connection and reload the page.')); });

  // the highest characters in the realm (only when the game's server answers)
  api('top').then(async ({ players }) => {
    if (!players?.length) return;
    const { RACES, CLASSES, rankFor } = await import('../../../js/data/game-data.mjs');
    fill(top, 
      h('h2', null, 'Highest in the realm'),
      h('ol.ladder', null, players.map((p, i) => h('li', null,
        h('span.ladder-place', null, String(i + 1)), h('span.ladder-name', null, p.name),
        h('span.ladder-what', null, [RACES[p.race]?.name, CLASSES[p.cls]?.name, rankFor(p.level)].filter(Boolean).join(', ')),
        h('span.ladder-level', null, `Level ${number(p.level)}`)))),
    );
    top.hidden = false;
  }).catch(() => {});

  const el = h('div.home', null,
    film.el,
    h('section.home-search', null,
      h('h1', null, 'Search the realm'),
      search,
      h('p.home-lede', null, 'Every weapon, skill, spell, race, creature and place a traveller can learn of, in one book.')),
    h('section.home-index', null, h('h2', null, 'The catalogue'), index, total),
    top,
    h('section.home-play', null,
      h('h2', null, 'Your account, outside the game'),
      h('p', null, 'Sign in with your game account to see your achievements, talk with friends, answer challenges and write to the Support Team.'),
      h('p.home-actions', null, h('a.button', { href: '../' }, 'Enter the realm'), h('a.button.quiet', { href: address('signin') }, 'Sign in'))),
  );
  return { el, leave: film.stop, title: () => 'Codex' };
}
