// Pieces more than one page draws: a race's crest and a news card.
import { h, day } from './dom.js';
import { address } from './app.js';
import { shot } from './news.js';

// each element's colour, for the race crests
export const ELEMENT_COLOUR = { Wind: '#8fd4c1', Earth: '#c9a46a', Nature: '#8cc45a', Lightning: '#f1d35a', Dark: '#a58ad8', Water: '#5fb2f0', Light: '#f5e7a8', Fire: '#f08a55' };

const SVG = 'http://www.w3.org/2000/svg';
// a shield in the race's element colour with the first letter of its name
export function crest(race, cls = 'crest') {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 48 56');
  svg.setAttribute('class', cls);
  svg.setAttribute('aria-hidden', 'true');
  svg.style.setProperty('--el', ELEMENT_COLOUR[race.element] || '#f5c84c');
  const shield = svg.appendChild(document.createElementNS(SVG, 'path'));
  shield.setAttribute('d', 'M24 2 45 9v17c0 14-9.500 23.500-21 28C12.500 49.500 3 40 3 26V9z');
  shield.setAttribute('class', 'crest-shield');
  const inner = svg.appendChild(document.createElementNS(SVG, 'path'));
  inner.setAttribute('d', 'M24 7 40 12.500v13.500c0 11-7.500 18.800-16 22.500C15.500 44.800 8 37 8 26V12.500z');
  inner.setAttribute('class', 'crest-inner');
  const letter = svg.appendChild(document.createElementNS(SVG, 'text'));
  letter.setAttribute('x', '24');
  letter.setAttribute('y', '35');
  letter.setAttribute('class', 'crest-letter');
  letter.textContent = race.name.slice(0, 1);
  return svg;
}

const when = (date) => day(new Date(`${date}T12:00:00Z`).getTime());
export const newsWhen = when;

export const newsCard = (n, big = false) => h(big ? 'article.news-card.lead' : 'article.news-card', null,
  h('a.news-link', { href: address('news', [n.id]) },
    h('span.news-pic', null, h('img', { src: shot(n.pic, !big), alt: '', loading: big ? 'eager' : 'lazy', decoding: 'async', width: big ? 1280 : 640, height: big ? 720 : 360 })),
    h('span.news-text', null,
      h('span.news-meta', null, h('span.tag', null, n.tag), h('time', { dateTime: n.date }, when(n.date))),
      h('span.news-title', null, n.title),
      h('span.news-lede', null, n.lede))));
