// The trailer with its own bar (play or pause, ten seconds back and on, the time line, full screen),
// on the Media page and in the window the front page's "Watch the trailer" opens. It has no sound.
import { h } from '../dom.js';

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
export function trailer({ autoplay = !still.matches } = {}) {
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
  if (autoplay) video.play().catch(() => {});
  box.append(video, h('div.trailer-controls', null,
    toggle, press('back', 'Back 10 seconds', () => skip(-10)), press('forward', 'Forward 10 seconds', () => skip(10)),
    now, line, total, full));
  return { el: box, stop: () => { video.pause(); document.removeEventListener('fullscreenchange', size); } };
}


// The trailer in a window over the page; it stops and is taken away when the window closes
export function watchTrailer() {
  const film = trailer({ autoplay: true });
  const shut = h('button.modal-close', { type: 'button', 'aria-label': 'Close the trailer', on: { click: () => box.close() } }, '×');
  const box = h('dialog.modal.modal-film', { 'aria-label': 'The Ascendant Realms trailer' }, shut, film.el);
  box.addEventListener('close', () => { film.stop(); box.remove(); });
  // pressing the dark space around the film closes it too
  box.addEventListener('click', (e) => { if (e.target === box) box.close(); });
  document.body.append(box);
  box.showModal();
}
