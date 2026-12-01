// The News page: every post, newest first, and one post on its own page.
import { h, fill } from '../dom.js';
import { address } from '../app.js';
import { NEWS, shot } from '../news.js';
import { newsCard, newsWhen } from '../parts.js';

const byId = Object.fromEntries(NEWS.map((n) => [n.id, n]));

function list() {
  return h('div', null,
    h('header.page-banner', null, h('div.wrap', null, h('p.eyebrow', null, 'News'), h('h1', null, 'News from the realm'), h('p.lede', null, 'Updates, new lands and changes to the game, as they arrive.'))),
    h('section.band', null, h('div.wrap', null, h('div.news-grid.all', null, NEWS.map((n, i) => newsCard(n, i === 0))))));
}

function post(n) {
  const i = NEWS.indexOf(n);
  const next = NEWS[i - 1], prev = NEWS[i + 1];
  return h('article.post', null,
    h('header.post-head', null,
      h('img.post-pic', { src: shot(n.pic), alt: '', decoding: 'async', width: 1280, height: 720 }),
      h('div.wrap', null,
        h('p.crumbs', null, h('a', { href: address('news') }, 'All news')),
        h('p.news-meta', null, h('span.tag', null, n.tag), h('time', { dateTime: n.date }, newsWhen(n.date))),
        h('h1', null, n.title))),
    h('div.wrap.post-body', null,
      h('p.lede', null, n.lede),
      n.body.map((p) => h('p', null, p)),
      h('nav.post-nav', { 'aria-label': 'More news' },
        prev ? h('a', { href: address('news', [prev.id]) }, h('small', null, 'Older'), prev.title) : h('span'),
        next ? h('a.next', { href: address('news', [next.id]) }, h('small', null, 'Newer'), next.title) : h('span'))));
}

export default function news(at) {
  const el = h('div.news-page');
  let state = at;
  const draw = () => {
    const n = byId[state.parts[0]];
    fill(el, state.parts.length ? (n ? post(n) : h('section.page', null, h('h1', null, 'No such news'), h('p', null, h('a', { href: address('news') }, 'See all the news'), '.'))) : list());
  };
  draw();
  return { el, update(next) { state = next; draw(); window.scrollTo(0, 0); }, title: () => byId[state.parts[0]]?.title || 'News' };
}
