// Gamepads (Xbox, PlayStation and anything else the browser shows as a standard pad).
//
// Buttons are keys: pressing one sends the same key message a keyboard key does, named Pad0 to
// Pad16, so every action can be put on any button in Controls just like on any key, and nothing
// else in the game needs to know about pads. The sticks are not keys: poll() hands them to the
// world each frame (left moves you, right turns the camera).
//
// While a window is open the pad works the window instead: the D-pad (or the buttons picked in
// Controls → Windows) or left stick moves between its buttons, A presses, B closes, and the right
// stick scrolls.
import { usePad, actionFor, codesFor, keyDevice } from './data/controls.mjs';
import { DEVICE_KINDS } from './data/device.mjs';

const DEAD = 0.18;            // a stick this close to its middle counts as let go
// the window buttons' steps (Controls → Windows: ui_up ... ui_right)
const STEP = { ui_up: [0, -1], ui_down: [0, 1], ui_left: [-1, 0], ui_right: [1, 0] };
const FIRST_REPEAT = 0.38, REPEAT = 0.13; // holding a direction in a window steps again and again
const CAN_FOCUS = 'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const REST = { lx: 0, ly: 0, rx: 0, ry: 0 };

const live = (v) => (Math.abs(v) < DEAD ? 0 : (v - Math.sign(v) * DEAD) / (1 - DEAD));
const key = (type, code, on = document.body) => on.dispatchEvent(new KeyboardEvent(type, { code, key: code, bubbles: true, cancelable: true }));
// which kind of pad, by its name; one the name doesn't give away is taken to be the console's own
// (on a Switch, a Switch pad) or, on anything else, an Xbox-style one
const styleOf = (pad) => (/playstation|dualsense|dualshock|sony|054c/i.test(pad.id) ? 'ps'
  : /nintendo|pro controller|joy-?con|057e/i.test(pad.id) ? 'nintendo'
    : /xbox|xinput|045e/i.test(pad.id) ? 'xbox' : DEVICE_KINDS[keyDevice().kind].pad);

// ---------- working a window ----------
// the window on top: a pop-up over everything, else the open window, else the whole page
function topWindow() {
  const pop = document.getElementById('item-pop');
  if (pop?.isConnected) return pop;
  const overlay = document.getElementById('overlay');
  return overlay && !overlay.classList.contains('hidden') ? overlay : document.body;
}
const middle = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
let lastAt = null; // where the pad's focus last was (a window redrawn after a press loses its focus)
function focusOn(el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'nearest', inline: 'nearest' }); lastAt = middle(el); }
function current(list) {
  if (list.includes(document.activeElement)) return document.activeElement;
  if (!lastAt || !list.length) return null;
  // (the window was redrawn: carry on from whatever now stands where the focus was)
  let best = null, near = 40;
  for (const el of list) { const m = middle(el), d = Math.hypot(m.x - lastAt.x, m.y - lastAt.y); if (d < near) { near = d; best = el; } }
  return best;
}
function candidates() { return [...topWindow().querySelectorAll(CAN_FOCUS)].filter((el) => el.getClientRects().length); }
// step to the nearest thing in that direction (a slider or a list of choices is changed by left and right)
function step(dx, dy) {
  const list = candidates(), cur = current(list);
  if (!cur) { if (list[0]) focusOn(list[0]); return; }
  if (dx && (cur.type === 'range' || cur.tagName === 'SELECT')) {
    if (cur.type === 'range') { if (dx > 0) cur.stepUp(); else cur.stepDown(); }
    else cur.selectedIndex = Math.max(0, Math.min(cur.options.length - 1, cur.selectedIndex + dx));
    cur.dispatchEvent(new Event('input', { bubbles: true }));
    cur.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  const from = middle(cur);
  let best = null, least = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const m = middle(el), ex = m.x - from.x, ey = m.y - from.y;
    const along = ex * dx + ey * dy, across = Math.abs(ex * dy) + Math.abs(ey * dx);
    if (along < 4) continue;
    const score = along + across * 2.5;
    if (score < least) { least = score; best = el; }
  }
  if (best) focusOn(best); else focusOn(cur);
}
// close the window on top: its × (or Close) button, else the Close key
function closeTop() {
  const top = topWindow(), x = top.querySelector('[data-pop-close], .sw-close, [data-close]');
  if (top !== document.body && x) { x.click(); return; }
  const code = codesFor('close').find((k, i) => k && i < 2);
  if (code) key('keydown', code, top);
}
function pressFocused() {
  const list = candidates(), cur = current(list);
  if (!cur) { if (list[0]) focusOn(list[0]); return; }
  focusOn(cur);
  if (cur.tagName !== 'SELECT' && !(cur.tagName === 'INPUT' && cur.type !== 'checkbox' && cur.type !== 'radio')) cur.click();
}
function scrollBy(px) {
  for (let el = current(candidates()) || topWindow().firstElementChild; el && el !== document.body; el = el.parentElement) {
    if (el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY)) { el.scrollTop += px; return; }
  }
}

// `windowOpen()`: a window is up, so the pad works it; `choosing()`: the player is picking a
// button for an action, so the next press is the choice; `onPad(style)`: a pad was plugged in or woke up
export function createGamepad({ windowOpen, choosing, onPad }) {
  const down = new Set();   // buttons held: Pad0 ...
  const sent = new Set();   // ...of those, the ones the game was told about (it must hear them let go)
  let seen = false, style = 'xbox', inUse = false;
  let heldDir = null, heldFor = 0, nextStep = 0;

  const found = (e) => { seen = true; style = styleOf(e.gamepad); usePad(inUse, style); onPad?.(style); };
  window.addEventListener('gamepadconnected', found);
  // a real key or the mouse: the hints go back to showing keys
  const keyboard = (e) => { if (e.isTrusted && inUse) { inUse = false; usePad(false, style); document.body.classList.remove('pad'); } };
  window.addEventListener('keydown', keyboard, true);
  window.addEventListener('mousedown', keyboard, true);
  const using = () => { if (!inUse) { inUse = true; usePad(true, style); document.body.classList.add('pad'); } };

  return {
    // once a frame: presses the buttons, works the open window, and returns the sticks (-1 to 1)
    poll(dt) {
      if (!seen) return REST;
      let pad = null;
      for (const p of navigator.getGamepads()) if (p?.connected && (!pad || p.mapping === 'standard')) pad = p;
      if (!pad) return REST;
      const open = !!windowOpen?.() && !choosing?.();
      for (let i = 0; i < pad.buttons.length && i <= 16; i++) {
        const b = pad.buttons[i], on = b.pressed || b.value > 0.5, code = `Pad${i}`;
        if (on === down.has(code)) continue;
        if (!on) { down.delete(code); if (sent.delete(code)) key('keyup', code); if (heldDir && codesFor(heldDir)[2] === code) heldDir = null; continue; }
        down.add(code);
        using();
        const ui = open && actionFor(code, { ctx: 'menu' });
        if (ui === 'ui_press') pressFocused();
        else if (ui === 'ui_back') closeTop();
        else if (STEP[ui]) { step(...STEP[ui]); heldDir = ui; heldFor = 0; nextStep = FIRST_REPEAT; }
        else { sent.add(code); key('keydown', code); }
      }
      const lx = live(pad.axes[0] || 0), ly = live(pad.axes[1] || 0), rx = live(pad.axes[2] || 0), ry = live(pad.axes[3] || 0);
      if (lx || ly || rx || ry) using();
      if (!open) return { lx, ly, rx, ry };
      // in a window: a held direction (D-pad or left stick) keeps stepping, the right stick scrolls
      const dir = heldDir !== null ? STEP[heldDir] : Math.abs(lx) > 0.6 || Math.abs(ly) > 0.6 ? (Math.abs(lx) > Math.abs(ly) ? [Math.sign(lx), 0] : [0, Math.sign(ly)]) : null;
      if (!dir) heldFor = 0;
      else {
        if (heldFor === 0 && heldDir === null) { step(...dir); nextStep = FIRST_REPEAT; }
        heldFor += dt;
        if (heldFor >= nextStep) { step(...dir); nextStep += REPEAT; }
      }
      if (ry) scrollBy(ry * 900 * dt);
      return REST;
    },
    dispose() {
      window.removeEventListener('gamepadconnected', found);
      window.removeEventListener('keydown', keyboard, true);
      window.removeEventListener('mousedown', keyboard, true);
      for (const code of sent) key('keyup', code);
      usePad(false, style);
      document.body.classList.remove('pad');
    },
  };
}
