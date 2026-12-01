// The luxury ships: what each one is, pictures of her outside and of every room inside her, what she
// has aboard, how big she is beside the others, and how fast she goes (with everything else that
// carries you about the world, for comparison). #/ships, and #/ships/<id> for one ship.
// The pictures are taken from the game's own 3D ships (public/js/world/yachts.js), so they show
// exactly what a player walks through.
import { h, fill, number } from '../dom.js';
import { address } from '../app.js';
import { BOATS, LUXURY_IDS } from '../../../js/data/boats.mjs';
import { MOUNTS } from '../../../js/data/mounts.mjs';
import { moneyWords } from '../../../js/data/money.mjs';
import { PICTURES } from '../ships-pictures.js';

const kmh = (ms) => Math.round(ms * 3.6);
const pic = (id, file) => `media/ships/${id}-${file}`;

// how fast everything goes, slowest first: [what, km/h, kind]
function speeds(highlight) {
  const rows = [
    ['Running, on foot', kmh(8), 'foot'], ['Sprinting, on foot', kmh(8 * 1.3), 'foot'],
    [`${MOUNTS.horse.name} at a gallop`, kmh(MOUNTS.horse.run), 'mount'], [`${MOUNTS.wild_horse.name} at a gallop`, kmh(MOUNTS.wild_horse.run), 'mount'],
    [`${MOUNTS.fire_wyvern.name}, flying`, kmh(MOUNTS.fire_wyvern.fly), 'fly'], [`${MOUNTS.storm_dragon.name}, flying`, kmh(MOUNTS.storm_dragon.fly), 'fly'],
    ['Great Galleon, open sea', kmh(BOATS.galleon.sea), 'ship'],
    ...LUXURY_IDS.map((id) => [`${BOATS[id].name}, open sea`, kmh(BOATS[id].sea), id === highlight ? 'this' : 'lux']),
  ];
  const top = Math.max(...rows.map((r) => r[1]));
  return h('section.ship-speeds', null, h('h2', null, 'How fast'),
    h('p.quiet', null, 'Near land every ship slows down to harbour speed. Out on the open sea, more than about 600 metres from any coast, she opens up to the speed below.'),
    h('ul.speed-bars', null, rows.map(([what, v, kind]) => h(`li.speed-${kind}`, null,
      h('span.speed-name', null, what),
      h('span.speed-bar', { style: { '--w': `${Math.max(1.5, (v / top) * 100).toFixed(1)}%` }, 'aria-hidden': 'true' }),
      h('span.speed-n', null, `${number(v)} km/h`)))));
}

function facts(B) {
  return h('dl.facts', null, [
    ['Length', `${B.len} m`], ['Beam (width)', `${B.beam} m`], ['Decks', `${B.decks} above the water, and a guest deck inside her hull`],
    ['Sleeps', `${B.guests} guests`], ['Near land', `${kmh(B.full)} km/h`], ['Open sea', `${number(kmh(B.sea))} km/h`],
    ['Draft', `${B.draft} m (she needs water deeper than that)`], ['Price', `${moneyWords(B.price)}, at any Shipwright`], ['Level', `${B.level} and up`],
  ].map(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
}

const card = (id) => {
  const B = BOATS[id];
  return h('li.ship-card', null, h('a', { href: address('ships', [id]) },
    h('img', { src: pic(id, 'outside-bow.jpg'), alt: `The ${B.name} at sea, seen from her starboard bow`, width: 640, height: 360, loading: 'lazy' }),
    h('span.ship-card-name', null, B.name),
    h('span.ship-card-line', null, `${B.len} m · ${B.decks} decks · sleeps ${B.guests} · up to ${number(kmh(B.sea))} km/h · ${moneyWords(B.price)}`)));
};

function listPage() {
  return h('section.page', null,
    h('h1', null, 'Luxury ships'),
    h('p.entry-text', null, 'Three modern motor yachts, bought outright with Gold from any Shipwright. Their engines care nothing for the wind, and on the open sea they are the fastest things in the world. Walk through every deck of her once she is yours.'),
    h('p.quiet', null, 'Everything aboard is halal: a prayer room or prayer hall with a qibla dial, a halal galley, a majlis for guests. No bar, no casino, no club.'),
    h('ul.ship-cards', null, LUXURY_IDS.map(card)),
    h('h2', null, 'Size beside each other'),
    h('figure.ship-figure', null, h('img', { src: 'media/ships/size-compare.jpg', alt: 'From above, left to right: the Great Galleon (36 m), the Pearl Yacht (32 m), the Sapphire Superyacht (55 m) and the Sovereign Gigayacht (80 m), sterns level', width: 1280, height: 720, loading: 'lazy' }),
      h('figcaption', null, `Sterns level, left to right: Great Galleon ${BOATS.galleon.len} m, ${LUXURY_IDS.map((id) => `${BOATS[id].name} ${BOATS[id].len} m`).join(', ')}.`)),
    speeds(null));
}

function shipPage(id) {
  const B = BOATS[id], pics = PICTURES[id] || [];
  const big = h('img.ship-big', { src: pic(id, pics[0]?.file || 'outside-bow.jpg'), alt: pics[0]?.caption || B.name, width: 1280, height: 720 });
  const cap = h('figcaption', null, pics[0]?.caption || '');
  const show = (p, btn) => {
    big.src = pic(id, p.file); big.alt = `${B.name}: ${p.caption}`; cap.textContent = p.caption;
    for (const b of thumbs.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b === btn));
  };
  const thumbs = h('ul.ship-thumbs', { 'aria-label': 'Pictures of her' }, pics.map((p, i) => h('li', null,
    h('button', { type: 'button', 'aria-pressed': String(i === 0), title: p.caption, on: { click(e) { show(p, e.currentTarget); } } },
      h('img', { src: pic(id, p.file), alt: p.caption, width: 160, height: 90, loading: 'lazy' })))));
  return h('article.page.ship', null,
    h('p.crumbs', null, h('a', { href: address('ships') }, 'All luxury ships')),
    h('h1', null, B.name),
    h('p.entry-text', null, B.text),
    h('figure.ship-figure', null, big, cap),
    thumbs,
    h('h2', null, 'Aboard her'),
    h('ul.ship-rooms', null, B.rooms.map((r) => h('li', null, r))),
    h('p.quiet', null, 'Everything aboard is halal. Nobody aboard needs a washroom: every being in the realm is a Construct.'),
    h('h2', null, 'Her measure'),
    facts(B),
    h('h2', null, 'Size beside the others'),
    h('figure.ship-figure', null, h('img', { src: 'media/ships/size-compare.jpg', alt: 'From above, left to right: the Great Galleon, the Pearl Yacht, the Sapphire Superyacht and the Sovereign Gigayacht, sterns level', width: 1280, height: 720, loading: 'lazy' }),
      h('figcaption', null, `Left to right: Great Galleon ${BOATS.galleon.len} m, ${LUXURY_IDS.map((x) => `${BOATS[x].name} ${BOATS[x].len} m`).join(', ')}.`)),
    speeds(id),
    h('p', null, h('a', { href: address('ships') }, 'See the other ships')));
}

export default function ships(at) {
  const el = h('div');
  let state = at;
  const draw = () => { const id = state.parts[0]; fill(el, id && BOATS[id]?.luxury ? shipPage(id) : listPage()); };
  draw();
  return {
    el,
    update(next) { state = next; draw(); window.scrollTo(0, 0); },
    title: () => (BOATS[state.parts[0]]?.luxury ? BOATS[state.parts[0]].name : 'Luxury ships'),
  };
}
