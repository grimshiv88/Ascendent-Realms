// The storage chest window (rules in data/chests.mjs): what your chest holds on one side, your bag on
// the other. Touch a thing to move the whole of it across. Only the owner can open a chest; anyone
// else is told it is locked. Setting a chest down from the Bag is here too.
import { ITEMS, stacksOf } from './data/items.mjs';
import { isArtifact } from './data/artifacts.mjs';
import { isChest, chestSlots, chestSpaces } from './data/chests.mjs';
import * as api from './api.js';

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
const nameOf = (e) => `${ITEMS[e.id]?.name || e.id}${e.plus ? ` +${e.plus}` : ''}`;
const row = (s, attr) => `<button type="button" class="shop-row smith-row" ${attr}="${esc(s.key)}"><span class="smith-pic"><img class="item-pic" data-icon="${esc(s.e.id)}" data-plus="${s.e.plus || 0}" alt=""><span class="bag-icon">${ITEMS[s.e.id]?.icon || '?'}</span></span><span class="shop-name"><b>${esc(nameOf(s.e))}</b>${s.n > 1 ? `<small>${s.n}x</small>` : ''}</span></button>`;

// `ui`: { game, popup(html, onClick) -> shows it, say(text), setLands(plots) }
export function chestWindow(ui) {
  const { game } = ui;
  // what in your bag can go in: not what you wear, not artifacts, not other chests
  const loose = () => stacksOf(game.character.inventory.filter((e) => !game.isEquipped(e) && !isArtifact(e.id) && !isChest(e.id)));

  function draw(box, chest, left, message = '') {
    const inside = stacksOf(chest.items);
    const html = `<div class="item-pop-box chest-box" role="dialog" aria-label="${esc(ITEMS[chest.kind].name)}">
      <button type="button" class="sw-close" data-pop-close aria-label="Close">×</button>
      <h3>${ITEMS[chest.kind].icon} Your ${esc(ITEMS[chest.kind].name.toLowerCase())}</h3>
      ${message ? `<p class="shop-msg" role="status">${esc(message)}</p>` : ''}
      <p class="bag-hint">${chestSpaces(chest.items)} of ${chest.slots} spaces used. Touch a thing to move all of it across. Only you can open this chest.</p>
      ${left ? `<div class="bag-actions"><button type="button" class="gold-button small" data-chest-gather>Bring in what was left behind (${left})</button></div><p class="bag-hint">Things were left in a chest on land you no longer hold. Bring them into this chest.</p>` : ''}
      <div class="chest-cols">
        <section><h4>In the chest</h4><div class="smith-list">${inside.map((s) => row(s, 'data-chest-take')).join('') || '<p class="bag-hint">Empty.</p>'}</div></section>
        <section><h4>In your bag</h4><div class="smith-list">${loose().map((s) => row(s, 'data-chest-put')).join('') || '<p class="bag-hint">Nothing to put in.</p>'}</div></section>
      </div>
      ${inside.length ? '' : `<div class="bag-actions"><button type="button" class="link-button" data-chest-lift>Pick the chest up (back into your bag)</button></div>`}
    </div>`;
    ui.popup(html, (e, close) => click(e, close, box, chest, left));
  }
  const fail = (box, chest, left, err) => draw(box, chest, left, err?.message || 'That did not work.');

  async function click(e, close, box, chest, left) {
    const put = e.target.closest('[data-chest-put]')?.dataset.chestPut;
    const take = e.target.closest('[data-chest-take]')?.dataset.chestTake;
    try {
      if (put) {
        const s = loose().find((x) => x.key === put);
        if (!s) return;
        // gear goes in piece by piece as it is; a pile goes in whole
        const items = s.e.uid ? s.all.map((x) => ({ ...x })) : [{ id: s.e.id, n: s.n }];
        const r = await api.chestAct({ act: 'put', c: chest.c, items });
        for (const x of items) if (x.uid) game.takeOut(x.uid); else game.removeItem(x.id, x.n);
        draw(box, r.chest, r.left, `${nameOf(s.e)} put in the chest.`);
      } else if (take) {
        const s = stacksOf(chest.items).find((x) => x.key === take);
        if (!s) return;
        if (!game.roomFor({ ...s.e })) { draw(box, chest, left, 'Your bag is full.'); return; }
        const r = await api.chestAct({ act: 'take', c: chest.c, want: [{ key: take, n: s.n }] });
        // into the bag; anything that won't fit after all goes straight back in
        const back = (r.out || []).filter((x) => !(x.uid ? game.putBack(x) : game.addItem(x.id, x.n)));
        const again = back.length ? await api.chestAct({ act: 'put', c: chest.c, items: back }) : r;
        draw(box, again.chest, again.left, back.length ? 'Your bag is full: some of it stays in the chest.' : `${nameOf(s.e)} taken out.`);
      } else if (e.target.closest('[data-chest-gather]')) {
        const r = await api.chestAct({ act: 'gather', c: chest.c });
        draw(box, r.chest, r.left, 'You bring in what was left behind.');
      } else if (e.target.closest('[data-chest-lift]')) {
        if (!game.roomFor({ id: chest.kind, n: 1 })) { draw(box, chest, left, 'Your bag is full.'); return; }
        const r = await api.chestAct({ act: 'lift', c: chest.c });
        game.addItem(r.kind, 1);
        ui.setLands(r.plots || []);
        close();
        ui.say(`You pick up your ${ITEMS[r.kind].name.toLowerCase()}. It is back in your bag.`);
      }
    } catch (err) { fail(box, chest, left, err); }
  }

  return {
    // a chest beside you: { piece, mine, owner }
    async open(box) {
      if (!box.mine) { ui.say(`This is ${box.owner}'s chest. It is locked.`); return; }
      try {
        const r = await api.chestAct({ act: 'open', c: box.piece.c });
        draw(box, r.chest, r.left);
      } catch (err) { ui.say(err.message || 'The chest won\'t open.'); }
    },
    // set a chest from your bag down where you stand
    async place(id, at) {
      if (!isChest(id) || !game.count(id)) return;
      try {
        const r = await api.chestAct({ act: 'place', t: id, ...at });
        game.removeItem(id, 1);
        ui.setLands(r.plots || []);
        ui.say(`Your ${ITEMS[id].name.toLowerCase()} stands here, with room for ${chestSlots(id)} things. Open it with the use key beside it.`);
      } catch (err) { ui.say(err.message || 'You can\'t set it down here.'); }
    },
  };
}