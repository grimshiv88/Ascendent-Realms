// The Media page: the trailer and the pictures, each opening large in a window you can step through.
import { h, fill } from '../dom.js';
import { address, replaceAddress } from '../app.js';
import { GALLERY, shot } from '../news.js';
import { icon } from '../icons.js';
import { trailer } from './trailer.js';

// one picture large, with Back and Next (the arrow keys too) and its caption
function viewer(start) {
  let at = start;
  const pic = h('img.viewer-pic', { alt: '' });
  const caption = h('p.viewer-caption');
  const show = () => {
    const [name, words] = GALLERY[at];
    pic.src = shot(name);
    pic.alt = words;
    caption.textContent = `${words}  ·  ${at + 1} of ${GALLERY.length}`;
    replaceAddress(address('media', [], { pic: name }));
  };
  const step = (by) => { at = (at + by + GALLERY.length) % GALLERY.length; show(); };
  const box = h('dialog.modal.viewer', { 'aria-label': 'Picture' },
    h('button.modal-close', { type: 'button', 'aria-label': 'Close', on: { click: () => box.close() } }, '×'),
    h('button.viewer-step.prev', { type: 'button', 'aria-label': 'Previous picture', on: { click: () => step(-1) } }, icon('left')),
    h('figure', null, pic, caption),
    h('button.viewer-step.next', { type: 'button', 'aria-label': 'Next picture', on: { click: () => step(1) } }, icon('right')));
  box.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); });
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  box.addEventListener('close', () => { box.remove(); if (location.hash.startsWith('#/media')) replaceAddress(address('media')); });
  document.body.append(box);
  show();
  box.showModal();
}

export default function media(at) {
  const film = trailer({ autoplay: false });
  const el = h('div', null,
    h('header.page-banner', null, h('div.wrap', null, h('p.eyebrow', null, 'Media'), h('h1', null, 'See the realm'), h('p.lede', null, 'The trailer and pictures taken in the game. Press a picture to see it large.'))),
    h('section.band', null, h('div.wrap', null, h('h2', null, 'The trailer'), h('div.film-frame', null, film.el))),
    h('section.band', null, h('div.wrap', null, h('h2', null, 'Pictures'),
      h('ul.gallery', null, GALLERY.map(([name, words], i) => h('li', null,
        h('button.gallery-pic', { type: 'button', on: { click: () => viewer(i) } },
          h('img', { src: shot(name, true), alt: words, loading: 'lazy', decoding: 'async', width: 640, height: 360 }),
          h('span.gallery-caption', null, words))))))));
  // an address naming a picture opens it (the front page's pictures link here)
  const asked = GALLERY.findIndex(([name]) => name === at.query.pic);
  if (asked >= 0) queueMicrotask(() => viewer(asked));
  return { el, leave: () => { film.stop(); document.querySelector('dialog.viewer')?.close(); }, title: () => 'Media' };
}
