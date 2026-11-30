// Dragging things about in the Bag, with a mouse or a finger (tapping still works as before):
// - onto another bag slot: the two swap places (an empty slot: it goes to the end)
// - onto a gear slot or onto your character: it is put on (food dragged onto you is eaten)
// - worn gear dragged into the bag: it is taken off
// - onto the hotbar row: it goes on that quick slot; a hotbar slot dragged onto another swaps them,
//   and dragged off the row it comes off the hotbar and back into the bag (things on the hotbar
//   are kept there, not in the bag grid)
// - out of the Bag window: one of it is dropped on the ground
// A mouse starts a drag by moving a few pixels; a finger by holding still for a moment first, so a
// quick swipe still scrolls the bag on a phone.
const MOVE_PX = 6, HOLD_MS = 280;

// `on`: { move(key, toKey|null), wear(key), takeOff(key), drop(key), hot(slot, key|null), hotSwap(a, b) }; `active()`: the Bag is showing
export function wireBagDrag(overlay, active, on) {
  let press = null, drag = null, swallowClick = false;

  const sourceOf = (t) => t.closest?.('.bag-grid .bag-slot[data-item], .gear-slot.filled[data-item], .bag-hotrow .hot-slot[data-item]');
  function start() {
    const el = press.el;
    const r = el.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'bag-ghost';
    ghost.style.width = `${r.width}px`; ghost.style.height = `${r.height}px`;
    ghost.append(...[...el.querySelectorAll('.item-pic, .bag-icon, .bag-n')].map((n) => n.cloneNode(true)));
    document.body.append(ghost);
    el.classList.add('drag-from');
    drag = { key: el.dataset.item, worn: el.classList.contains('gear-slot'), hot: el.dataset.hot != null ? Number(el.dataset.hot) : null, el, ghost, over: null, dx: r.width / 2, dy: r.height / 2 };
    place(press.x, press.y);
  }
  function place(x, y) {
    drag.ghost.style.transform = `translate(${x - drag.dx}px, ${y - drag.dy}px)`;
    const t = targetAt(x, y);
    const over = t?.el || null;
    if (over !== drag.over) { drag.over?.classList.remove('drag-over'); over?.classList.add('drag-over'); drag.over = over; }
  }
  function targetAt(x, y) {
    const hit = document.elementFromPoint(x, y);
    if (!hit) return { kind: 'out' };
    const hot = hit.closest('.bag-hotrow .hot-slot');
    if (hot) return { kind: 'hot', el: hot, i: Number(hot.dataset.hot) };
    const slot = hit.closest('.bag-grid .bag-slot');
    if (slot) return { kind: 'bag', el: slot, key: slot.dataset.item || null };
    const gear = hit.closest('.gear-slot');
    if (gear) return { kind: 'wear', el: gear };
    const me = hit.closest('[data-preview]');
    if (me) return { kind: 'wear', el: me };
    if (!hit.closest('.bag-window')) return { kind: 'out' };
    return null;
  }
  function finish(x, y) {
    const d = drag;
    end();
    const t = targetAt(x, y);
    if (!t) return;
    if (d.hot != null) { // from the hotbar row
      if (t.kind === 'hot') on.hotSwap(d.hot, t.i); else if (t.kind === 'wear') on.wear(d.key); else on.hot(d.hot, null);
      return;
    }
    if (t.kind === 'hot') on.hot(t.i, d.key);
    else if (t.kind === 'bag') { if (d.worn) on.takeOff(d.key); else if (t.key !== d.key) on.move(d.key, t.key); }
    else if (t.kind === 'wear') { if (!d.worn) on.wear(d.key); }
    else if (t.kind === 'out') on.drop(d.key);
  }
  function end() {
    clearTimeout(press?.timer);
    if (drag) { drag.ghost.remove(); drag.el.classList.remove('drag-from'); drag.over?.classList.remove('drag-over'); swallowClick = true; }
    press = null; drag = null;
  }

  overlay.addEventListener('pointerdown', (e) => {
    if (!active() || e.button > 0 || press) return;
    const el = sourceOf(e.target);
    if (!el) return;
    press = { el, id: e.pointerId, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', timer: null };
    // a finger holds still for a moment to pick the item up
    if (press.touch) press.timer = setTimeout(() => { if (press && !drag) { start(); navigator.vibrate?.(15); } }, HOLD_MS);
  });
  window.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (drag) { place(e.clientX, e.clientY); return; }
    const far = Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_PX;
    if (!far) return;
    if (press.touch) { clearTimeout(press.timer); press = null; return; } // a swipe: let it scroll
    press.x = e.clientX; press.y = e.clientY;
    start();
  });
  window.addEventListener('pointerup', (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (drag) finish(e.clientX, e.clientY); else end();
  });
  window.addEventListener('pointercancel', (e) => { if (press && e.pointerId === press.id) end(); });
  // while a finger carries an item the page mustn't scroll (and a long press mustn't open a menu)
  window.addEventListener('touchmove', (e) => { if (drag) e.preventDefault(); }, { passive: false });
  overlay.addEventListener('contextmenu', (e) => { if (press || drag) e.preventDefault(); });
  // the click that ends a drag isn't a tap on the item
  overlay.addEventListener('click', (e) => { if (swallowClick) { swallowClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
  overlay.addEventListener('pointerdown', () => { swallowClick = false; }, true);
}
