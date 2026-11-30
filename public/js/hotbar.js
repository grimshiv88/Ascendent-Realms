// The item hotbar along the bottom of the screen (rules in data/hotbar.mjs): tap or click a slot to
// take that thing in hand, tap the one in hand again to use it. Things are put on it from the Bag.
import { ITEMS } from './data/items.mjs';
import { HOT_SLOTS } from './data/hotbar.mjs';
import { codeFor, keyName } from './data/controls.mjs';
import { fillIcons } from './characters/icons.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const keyOf = (e) => e.uid || e.id;

// one slot's button, for the screen (`inBag` false) or for the Bag window's hotbar row
export function hotSlotHtml(game, i, inBag = false) {
  const s = game.character.hotbar[i], e = game.hotEntry(i), n = game.hotCount(i);
  const it = s && ITEMS[s.id];
  const key = codeFor(`hot${i + 1}`);
  const picked = !inBag && game.character.hotPick === i;
  return `<button type="button" class="hot-slot${picked ? ' picked' : ''}${it && !e ? ' gone' : ''}" data-hot="${i}"${e ? ` data-item="${esc(keyOf(e))}"` : ''}${it ? ` title="${esc(it.name)}${n > 1 ? ` (${n})` : ''}"` : ''}>
    ${it ? `<img class="item-pic" data-icon="${esc(s.id)}" data-plus="${e?.plus || 0}" alt=""><span class="bag-icon">${it.icon}</span>` : ''}${n > 1 ? `<span class="bag-n">${n}x</span>` : ''}<span class="hot-key">${key ? esc(keyName(key)) : i + 1}</span></button>`;
}

// `use()`: use the thing in hand
export function createHotbar(host, game, { use }) {
  document.getElementById('hotbar')?.remove(); // (a new game after a death builds it again)
  const el = document.createElement('div');
  el.id = 'hotbar';
  el.setAttribute('aria-label', 'Hotbar');
  host.append(el);
  let sig = '';
  function draw() {
    const c = game.character;
    const now = JSON.stringify([c.hotbar, c.hotPick, c.hotbar.map((_, i) => [game.hotCount(i), game.hotEntry(i)?.uid]), Array.from({ length: HOT_SLOTS }, (_, i) => codeFor(`hot${i + 1}`))]);
    if (now === sig) return;
    sig = now;
    el.innerHTML = Array.from({ length: HOT_SLOTS }, (_, i) => hotSlotHtml(game, i)).join('');
    fillIcons(el);
  }
  el.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('[data-hot]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    const i = Number(b.dataset.hot);
    if (game.character.hotPick === i) use(); else game.pickHot(i);
    draw();
  });
  // the wheel (when Sensitivity → Mouse wheel says so) moves along the bar a step at a time (a trackpad's many small turns add up first)
  let wheel = 0;
  return {
    draw,
    wheel(dy) {
      wheel += dy;
      if (Math.abs(wheel) < 50) return true;
      game.pickHot(game.character.hotPick + Math.sign(wheel));
      wheel = 0;
      draw();
      return true;
    },
    show(on) { el.hidden = !on; },
  };
}
