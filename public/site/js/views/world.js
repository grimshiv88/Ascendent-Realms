// The World page: the races of both sides, the classes, and the lands.
import { h, fill, number } from '../dom.js';
import { address, replaceAddress } from '../app.js';
import { LANDS, shot } from '../news.js';
import { crest, ELEMENT_COLOUR } from '../parts.js';

const STATS = [['str', 'Strength'], ['agi', 'Agility'], ['dex', 'Dexterity'], ['sta', 'Stamina'], ['int', 'Intelligence']];
// Classes kept off this page: the hidden ones (found in play, never told), and the Mage, whose spells
// are being taken out of the game (no magic: elements are machine-made).
const KEPT_OFF = new Set(['mage']);

function raceCard(id, r, picked) {
  return h(picked ? 'article.race-card.picked' : 'article.race-card', { id: `race-${id}`, style: { '--el': ELEMENT_COLOUR[r.element] || '#f5c84c' } },
    h('header.race-card-head', null, crest(r, 'crest big'),
      h('div', null, h('h3', null, r.name), h('p.race-tags', null, h('span.tag', null, r.side === 'player' ? 'Player race' : 'Monster race'), h('span.tag.el', null, r.element)))),
    h('p', null, r.blurb),
    h('p.race-home', null, h('span.quiet', null, 'Home: '), r.home),
    h('dl.race-stats', null, STATS.map(([k, name]) => h('div', null, h('dt', null, name),
      h('dd', null, h('span.bar', null, h('span', { style: { '--share': String(Math.min(1, (r.stats[k] || 0) / 16)) } })), h('span.race-n', null, number(r.stats[k])))))),
    r.expMult > 1 ? h('p.quiet.race-note', null, `Grows more slowly: needs ${Math.round((r.expMult - 1) * 100)}% more experience to level.`) : null);
}

export default function world(at) {
  const races = h('div.race-grid', { 'aria-busy': 'true' });
  const monsters = h('div.race-grid');
  const classes = h('ul.class-grid');
  import('../../../js/data/game-data.mjs').then(({ RACES, CLASSES }) => {
    const all = Object.entries(RACES);
    fill(races, all.filter(([, r]) => r.side === 'player').map(([id, r]) => raceCard(id, r, id === at.query.race)));
    fill(monsters, all.filter(([, r]) => r.side === 'monster').map(([id, r]) => raceCard(id, r, id === at.query.race)));
    races.removeAttribute('aria-busy');
    fill(classes, Object.entries(CLASSES).filter(([id, c]) => !c.hidden && !KEPT_OFF.has(id)).map(([id, c]) => h('li.class-card', null,
      h('h3', null, h('a', { href: address('codex', ['classes', id]) }, c.name)),
      h('p', null, c.blurb),
      c.minLevel ? h('p.quiet', null, `From level ${c.minLevel}, through a guild.`) : null)));
    // a race asked for from the front page comes into view
    if (at.query.race) requestAnimationFrame(() => { document.getElementById(`race-${at.query.race}`)?.scrollIntoView({ block: 'center' }); replaceAddress(address('world')); });
  }).catch(() => fill(races, h('p.quiet', null, 'The races didn\'t load. Check your connection and reload the page.')));

  const el = h('div', null,
    h('header.page-banner.with-pic', null, h('img.banner-pic', { src: shot('capital-from-above'), alt: '', decoding: 'async' }),
      h('div.wrap', null, h('p.eyebrow', null, 'The World'), h('h1', null, 'A realm at real scale'),
        h('p.lede', null, 'Twelve lands, great walled cities, monster citadels and a tower that climbs past the clouds. Every being in it is a Construct, built around a Core Crystal.'))),
    h('section.band', null, h('div.wrap', null, h('p.eyebrow', null, 'Player side'), h('h2', null, 'Player races'), races)),
    h('section.band.band-dark', null, h('div.wrap', null, h('p.eyebrow', null, 'Monster side'), h('h2', null, 'Monster races'),
      h('p.lede', null, 'Monster players begin in their own cities and dens. Their look grows as they level, and each evolution changes it far more.'), monsters)),
    h('section.band', null, h('div.wrap', null, h('p.eyebrow', null, 'Your calling'), h('h2', null, 'Classes'),
      h('p.lede', null, 'Your class is revealed at the Ceremony, at the age of seven.'), classes)),
    h('section.band.band-dark', null, h('div.wrap', null, h('p.eyebrow', null, 'Where you will go'), h('h2', null, 'The lands'),
      h('ul.land-grid.wide', null, LANDS.map((l) => h('li.land', null,
        h('img', { src: shot(l.pic, true), alt: '', loading: 'lazy', decoding: 'async', width: 640, height: 360 }),
        h('div.land-text', null, h('h3', null, l.name), h('p', null, l.text))))))));
  return { el, title: () => 'The World' };
}
