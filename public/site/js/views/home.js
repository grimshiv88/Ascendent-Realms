// The front page: the trailer, the search box, the catalogue of everything in the Codex, and the
// highest characters in the realm.
import { h, fill, number } from '../dom.js';
import { api } from '../api.js';
import { address } from '../app.js';

const still = window.matchMedia('(prefers-reduced-motion: reduce)');

// The pictures on the trailer's buttons, drawn as lines like the tab bar's
const SVG = 'http://www.w3.org/2000/svg';
const ICONS = {
  play: ['M8 5.500v13l10.500-6.500z'],
  pause: ['M8.500 5.500v13', 'M15.500 5.500v13'],
  back: ['M12 5a7.500 7.500 0 1 1-7.200 5.400', 'M12 2 8.500 5 12 8'],
  forward: ['M12 5a7.500 7.500 0 1 0 7.200 5.400', 'M12 2l3.500 3L12 8'],
  full: ['M4 9V4h5', 'M15 4h5v5', 'M20 15v5h-5', 'M9 20H4v-5'],
  small: ['M9 4v5H4', 'M20 9h-5V4', 'M15 20v-5h5', 'M4 15h5v5'],
};
function icon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of ICONS[name]) svg.appendChild(document.createElementNS(SVG, 'path')).setAttribute('d', d);
  if (name === 'back' || name === 'forward') {
    const ten = svg.appendChild(document.createElementNS(SVG, 'text'));
    ten.setAttribute('x', '12');
    ten.setAttribute('y', '15.500');
    ten.textContent = '10';
  }
  return svg;
}
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// The trailer with its own bar: play or pause, ten seconds back and on, the time line, full screen
function trailer() {
  const video = h('video.trailer-film', {
    src: 'media/trailer.mp4', poster: 'media/trailer-poster.jpg', muted: true, loop: true, playsInline: true, preload: 'metadata',
    'aria-label': 'The Ascendant Realms trailer. It has no sound.',
  });
  const press = (name, label, click) => h('button.trailer-button', { type: 'button', 'aria-label': label, title: label, on: { click } }, icon(name));
  const length = () => (Number.isFinite(video.duration) ? video.duration : 0);
  const skip = (by) => { video.currentTime = Math.min(Math.max(video.currentTime + by, 0), Math.max(length() - 0.1, 0)); };
  const toggle = press('play', 'Play', () => (video.paused ? video.play().catch(() => {}) : video.pause()));
  const now = h('span.trailer-time', null, '0:00');
  const total = h('span.trailer-time', null, '0:00');
  const line = h('input.trailer-line', { type: 'range', min: 0, max: 0, step: 0.1, value: 0, 'aria-label': 'Place in the trailer' });
  line.addEventListener('input', () => { video.currentTime = Number(line.value); });
  const box = h('div.trailer');
  // a phone's Safari can only fill the screen with the film itself; elsewhere the bar comes along
  const filled = () => document.fullscreenElement === box;
  const full = press('full', 'Full screen', () => {
    if (filled()) document.exitFullscreen();
    else if (box.requestFullscreen) box.requestFullscreen().catch(() => {});
    else video.webkitEnterFullscreen?.();
  });
  const swap = (button, name, label) => { button.replaceChildren(icon(name)); button.title = label; button.setAttribute('aria-label', label); };
  const state = () => (video.paused ? swap(toggle, 'play', 'Play') : swap(toggle, 'pause', 'Pause'));
  const place = () => {
    const end = length();
    line.max = end;
    line.value = video.currentTime;
    line.style.setProperty('--played', `${end ? (video.currentTime / end) * 100 : 0}%`);
    now.textContent = clock(video.currentTime);
    total.textContent = clock(end);
    line.setAttribute('aria-valuetext', `${now.textContent} of ${total.textContent}`);
  };
  const size = () => (filled() ? swap(full, 'small', 'Leave full screen') : swap(full, 'full', 'Full screen'));
  video.addEventListener('play', state);
  video.addEventListener('pause', state);
  for (const on of ['timeupdate', 'durationchange', 'seeked']) video.addEventListener(on, place);
  document.addEventListener('fullscreenchange', size);
  // it plays by itself (silently) unless the visitor asked their device for less motion
  if (!still.matches) video.play().catch(() => {});
  box.append(video, h('div.trailer-controls', null,
    toggle, press('back', 'Back 10 seconds', () => skip(-10)), press('forward', 'Forward 10 seconds', () => skip(10)),
    now, line, total, full));
  return { el: box, stop: () => { video.pause(); document.removeEventListener('fullscreenchange', size); } };
}

export default function home() {
  const film = trailer();
  const q = h('input.plaque-input', { id: 'q', type: 'search', name: 'q', placeholder: 'Weapons, skills, places', autocomplete: 'off', spellcheck: false, maxLength: 60 });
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
    h('section.home-index', null, h('h2', null, 'Luxury ships'),
      h('p', null, 'Three modern motor yachts, the fastest things on the open sea. ', h('a', { href: address('ships') }, 'See inside them, how big they are and how fast they go'), '.')),
    top,
    h('section.home-play', null,
      h('h2', null, 'Your account, outside the game'),
      h('p', null, 'Sign in with your game account to see your achievements, talk with friends, answer challenges and write to the Support Team.'),
      h('p.home-actions', null, h('a.button', { href: '../' }, 'Enter the realm'), h('a.button.quiet', { href: address('signin') }, 'Sign in'))),
  );
  return { el, leave: film.stop, title: () => 'Codex' };
}
