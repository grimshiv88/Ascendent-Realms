// A merchant caravan's wares (data/caravans.mjs): what the merchant on the wagon has to sell, how
// many are left, and what each costs here. Goods scarce in this land cost more, plentiful ones less.
import { ITEMS } from './data/items.mjs';
import { money } from './data/money.mjs';
import { stopName } from './data/caravans.mjs';
import { standing } from './data/goods.mjs';
import { regionName } from './data/world-layout.mjs';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const NOTE = { rare: 'Not found in this land', import: 'Brought in', home: 'From this land' };

// `van`: what world.caravanTrader() gave (the merchant beside you)
export function renderCaravan(el, game, van, message = '') {
  const rows = van.cargo.goods.map((g) => {
    const it = ITEMS[g.id], left = game.caravanLeft(van.key, g.id), note = NOTE[standing(g.id, van.land)];
    return `<div class="bounty"><b data-info="${esc(g.id)}">${it.icon || ''} ${esc(it.name)}</b>
      <span>${money(g.price)} each · ${left ? `${left} left` : 'sold out'}${note ? ` · <small>${note}</small>` : ''}</span>
      <span><button type="button" class="gold-button small" data-caravan-buy="${esc(g.id)}" ${left && game.character.coins >= g.price ? '' : 'disabled'}>Buy one</button></span></div>`;
  }).join('');
  el.innerHTML = `
    <div class="system-window quest-window" role="dialog" aria-label="Merchant caravan">
      <button type="button" class="sys-close" data-close aria-label="Close">×</button>
      <div class="sys-title"><span class="sys-bang">!</span><h2>${esc(van.name)}'s caravan</h2></div>
      <p class="sys-top">${van.resting ? `Resting at ${esc(stopName(van.to))}` : `On the road from ${esc(stopName(van.from))} to ${esc(stopName(van.to))}`} · ${esc(van.cargo.words)} · ${esc(regionName(van.land))}</p>
      <p class="sys-msg" role="status">${esc(message)}</p>
      <p class="sys-hint">"Welcome, friend! Everything here is honest and halal. Goods that are hard to find in these parts cost a little more, I'm afraid; the road is long." You have ${money(game.character.coins)}.</p>
      <div class="quest-list">${rows || '<p class="sys-hint">The wagon is empty: everything is sold.</p>'}</div>
    </div>`;
}
