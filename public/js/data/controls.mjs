// The keys the game listens to. Every action can be put on any key (or a mouse button), with a main
// key and a second key, and on a gamepad button (the third slot); any of them can be left empty. The choice is saved with the
// player's account (and in this browser), so it follows them to any computer.
// Only Esc can't be taken: it always opens the menu, so nobody can lock themselves out.

// The tabs of the Controls screen, each with its own icon (drawn in status.js)
export const CATEGORIES = [
  ['move', 'Movement'],
  ['combat', 'Combat'],
  ['camera', 'Camera'],
  ['feel', 'Sensitivity'],
  ['fly', 'Flying & riding'],
  ['world', 'Actions'],
  ['windows', 'Windows'],
  ['build', 'Building'],
  ['admin', 'Admin'],
];

// [action, name, [main key, second key], tab, what it does]
// Actions in the 'build' group only work while you build, so they may share keys with the rest.
// Fly up shares the Jump key on purpose (you can't jump in the air), so the two never clash.
export const CONTROLS = [
  ['forward', 'Walk forward', ['KeyW', 'ArrowUp'], 'move', 'Tap twice quickly to walk on your own (auto-walk).'],
  ['back', 'Walk back', ['KeyS', 'ArrowDown'], 'move'],
  ['left', 'Left', ['KeyA', 'ArrowLeft'], 'move'],
  ['right', 'Right', ['KeyD', 'ArrowRight'], 'move'],
  ['run', 'Run (hold)', ['ShiftLeft', 'ShiftRight'], 'move', 'Tap it twice and hold it to sprint (uses stamina).'],
  ['jump', 'Jump', ['Space', null], 'move', 'Moving at a low fence, wall or rock: vault over it. In front of a ledge your hands reach: pull yourself up. Walk into a cliff to climb it (uses stamina).'],
  ['slide', 'Slide (while running)', ['KeyE', null], 'move', 'Running: drop into a slide. Shares E with Use: standing or walking, E uses what is in front of you.'],
  ['autowalk', 'Auto-walk on / off', [null, null], 'move', 'Keep walking forward without holding a key.'],
  ['attack', 'Attack', [null, null], 'combat', 'Clicking the game attacks (and so does the Use key with nothing in front of you). On a dragon or wyvern, hold the left mouse button (or Use) to breathe at the dot; let go and it stops.'],
  ['spell', 'Change spell (staff)', ['KeyX', null], 'combat'],
  ['unique', 'Unique Skill', ['KeyU', null], 'combat'],
  ['mythic', 'Mythic weapon skill', ['KeyJ', null], 'combat'],
  ['beast', 'Monster form power', ['Mouse4', 'Minus'], 'combat', 'Monster races only: your race\'s own power (Dragon Breath, Engulf, Tail Sweep...). It works only in your full monster form, never in humanoid form.'],
  ['lockon', 'Lock on to a foe', ['Mouse3', 'Tab'], 'combat', 'The camera holds on the nearest foe in front of you and your blows aim at it. Press again to let go.'],
  ['useitem', 'Use the item in hand (hotbar)', ['Mouse2', null], 'combat', 'Eats or drinks the food or potion picked on the hotbar, holds a torch, or puts on (or takes off) armour there.'],
  ['hotnext', 'Hotbar: next slot', [null, null], 'combat', 'The mouse wheel does this too (Ctrl + wheel zooms the camera).'],
  ['hotprev', 'Hotbar: slot before', [null, null], 'combat', 'The mouse wheel does this too.'],
  ['hot1', 'Hotbar slot 1', [null, null], 'combat'],
  ['hot2', 'Hotbar slot 2', [null, null], 'combat'],
  ['hot3', 'Hotbar slot 3', [null, null], 'combat'],
  ['hot4', 'Hotbar slot 4', [null, null], 'combat'],
  ['hot5', 'Hotbar slot 5', [null, null], 'combat'],
  ['hot6', 'Hotbar slot 6', [null, null], 'combat'],
  ['hot7', 'Hotbar slot 7', [null, null], 'combat'],
  ['hot8', 'Hotbar slot 8', [null, null], 'combat'],
  ['dodge', 'Dodge roll', ['AltLeft', null], 'combat', 'A quick roll the way you are moving (or back, standing still). Nothing can hit you in the middle of it. Uses stamina. Tapping left, right or back twice rolls too (Sensitivity can turn that off).'],
  ['view', 'First / third person', ['F5', null], 'camera'],
  ['zoomin', 'Camera closer', [null, null], 'camera', 'The same as scrolling the mouse wheel up.'],
  ['zoomout', 'Camera further', [null, null], 'camera', 'The same as scrolling the mouse wheel down.'],
  ['mouse', 'Free the mouse / catch it again', [null, null], 'camera', 'Lets the mouse go so you can click windows, or catches it again to turn the camera.'],
  ['mount', 'Call your mount', ['KeyH', null], 'fly', 'Your horse, donkey, camel, dragon or wyvern comes to you. It never puts you on its back.'],
  ['ride', 'Get on / get off your mount', ['Backquote', null], 'fly', 'Beside your mount: climb on. On its back: get off (a dragon or wyvern lands first). At the helm of your boat: step off her.'],
  ['flyland', 'Land (dragon / wyvern)', ['Backquote', null], 'fly', 'In the air, your dragon or wyvern glides down and lands. Holding Fly down (or Shift) down to the ground lands too.'],
  ['dragon', 'Your dragon: attack / come back', ['Digit7', null], 'fly', 'Sets your tamed dragon or wyvern on the foe in front of you, or calls it back. On its back, it breathes a burst at the dot in the middle of the screen.'],
  ['voicecmd', 'Voice commands on / off', ['Digit8', null], 'combat', 'Listens to your microphone: say your pet\'s name and an order ("Ignis, attack"), or a skill or spell name.'],
  ['flyup', 'Fly up / climb', ['Space', null], 'fly', 'On a dragon or wyvern, or with the admin Fly power.'],
  ['flydown', 'Fly down / dive', [null, null], 'fly', 'Pick any key you like. Until you do, Run (Shift) dives.'],
  ['interact', 'Use: talk / open / pick up / get on', ['KeyF', 'KeyE'], 'world', 'A prompt on screen says what it does where you stand. With nothing in front of you it swings your weapon.'],
  ['chat', 'Open chat', ['Enter', null], 'world', 'Works while the mouse turns the camera: it frees the mouse and puts you in the chat box. Send or press Esc to go back to the game.'],
  ['sleep', 'Sleep / wake', ['KeyZ', null], 'world'],
  ['torch', 'Torch', ['KeyT', null], 'world'],
  ['tent', 'Pitch / pack tent', ['KeyP', null], 'world'],
  ['portal', 'Use a portal', ['KeyG', null], 'world'],
  ['land', 'Land grid', ['KeyL', null], 'world'],
  ['status', 'Status', ['KeyC', null], 'windows'],
  ['bag', 'Bag', ['KeyI', null], 'windows'],
  ['shop', 'Shop', ['KeyB', null], 'windows'],
  ['smith', 'Blacksmith', ['KeyN', null], 'windows'],
  ['quests', 'Quests', ['KeyQ', null], 'windows'],
  ['skills', 'Skills', ['KeyK', null], 'windows'],
  ['pets', 'Pets, mounts & ships', ['Digit0', null], 'windows', 'Your pets, horses, farm animals and boats: their stats, levels, skills and orders, and calling, feeding and launching them.'],
  ['groups', 'Party and guild', ['KeyY', null], 'windows'],
  ['trade', 'Trade with a player', ['Digit9', null], 'windows', 'Swap items and coins with a player standing next to you.'],
  ['map', 'World map', ['KeyM', null], 'windows'],
  ['rankings', 'Top players', ['KeyR', null], 'windows'],
  ['settings', 'Settings', ['KeyO', null], 'windows'],
  ['controls', 'Controls (change keys)', [null, null], 'windows'],
  ['help', 'Key guide', ['Slash', null], 'windows'],
  ['builder', 'Builder View', ['KeyV', null], 'build', 'Shift + this key builds walking around instead.'],
  ['walkbuild', 'Build walking around', [null, null], 'build'],
  ['b_place', 'Place a piece (building)', ['KeyE', null], 'build', 'Only while you build.'],
  ['b_turn', 'Turn a piece (building)', ['KeyR', null], 'build', 'Only while you build.'],
  ['b_up', 'Storey up (building)', ['PageUp', null], 'build', 'Only while you build.'],
  ['b_down', 'Storey down (building)', ['PageDown', null], 'build', 'Only while you build.'],
  ['powers', 'Admin powers panel', [null, null], 'admin', 'For accounts the owner gave powers to.'],
  ['radar', 'Dragon radar range', [null, null], 'admin', 'For accounts with the Dragon radar power.'],
];
export const CONTROL = Object.fromEntries(CONTROLS.map((c) => [c[0], { id: c[0], name: c[1], keys: c[2], tab: c[3], about: c[4] || '' }]));

// Gamepad buttons are keys named Pad0 to Pad16, numbered as every browser numbers a standard pad
// (see gamepad.js, which presses them). The sticks are not keys: left moves you, right turns the camera.
// Where each action starts on a pad (the rest start with no button; the player can change them all):
const PAD_DEFAULTS = {
  jump: 'Pad0', flyup: 'Pad0', dodge: 'Pad1', interact: 'Pad2', ride: 'Pad3', flyland: 'Pad3',
  spell: 'Pad4', unique: 'Pad5', run: 'Pad6', attack: 'Pad7', map: 'Pad8', bag: 'Pad9',
  autowalk: 'Pad10', lockon: 'Pad11', view: 'Pad16', mount: 'Pad12', torch: 'Pad13', quests: 'Pad14', skills: 'Pad15',
  b_place: 'Pad2', b_turn: 'Pad3', b_up: 'Pad12', b_down: 'Pad13',
};
export const PAD_SLOT = 2; // the gamepad's slot of an action: [main key, second key, gamepad button]
const SLOTS = [0, 1, PAD_SLOT];
export const isPad = (code) => /^Pad\d+$/.test(code || '');
// what the buttons are called on the two kinds of pad
const PAD_NAMES = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick click', 'Right stick click', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'Xbox button'],
  ps: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Share', 'Options', 'L3', 'R3', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right', 'PS button'],
};
let padStyle = 'xbox', padInUse = false;
// the pad in the player's hands: its kind (for the names), and whether it was the last thing they used (for hints)
export function usePad(inUse, style = padStyle) { padInUse = inUse; padStyle = PAD_NAMES[style] ? style : 'xbox'; }

const DEFAULTS = Object.fromEntries(CONTROLS.map(([id, , k]) => [id, [...k, PAD_DEFAULTS[id] || null]]));
// keys no action can take
export const FIXED_KEYS = ['Escape'];
const BUILD = new Set(CONTROLS.filter((c) => c[3] === 'build' && c[0].startsWith('b_')).map((c) => c[0]));
// two actions may share a key without it being a clash
const SHARES = [['jump', 'flyup'], ['ride', 'flyland'], ['interact', 'slide']]; // (Land works in the air, Get off on the ground; Slide only while running)
const canShare = (a, b) => (BUILD.has(a) !== BUILD.has(b)) || SHARES.some(([x, y]) => (x === a && y === b) || (x === b && y === a));

const STORE = 'ar-keys';
let keys = clean({});
let saver = null; // sends the keys to the account

// keys as saved: { action: [main, second, gamepad] }; older saves had no gamepad slot (it takes
// the starting button), and the oldest were { action: 'KeyX' }
function clean(saved) {
  const out = {};
  // keys saved before the Use key moved to F (Attack was F, Use was E): F and E both use now, the
  // mouse attacks, and E also slides while running
  if (saved && !('slide' in saved) && [saved.attack].flat()[0] === 'KeyF' && [saved.interact].flat()[0] === 'KeyE') {
    saved = { ...saved, attack: [null, null], interact: ['KeyF', 'KeyE'] };
  }
  for (const id of Object.keys(DEFAULTS)) {
    let v = saved?.[id];
    if (typeof v === 'string' || v === null) v = [v, DEFAULTS[id][1]];
    if (!Array.isArray(v)) v = DEFAULTS[id];
    if (v.length <= PAD_SLOT) v = [v[0], v[1], DEFAULTS[id][PAD_SLOT]];
    out[id] = SLOTS.map((i) => (typeof v[i] === 'string' && /^[A-Za-z0-9]{1,24}$/.test(v[i]) && !FIXED_KEYS.includes(v[i]) && isPad(v[i]) === (i === PAD_SLOT) ? v[i] : null));
  }
  return out;
}
function fromBrowser() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (!raw) return null;
    // (old saves: the arrows always moved and Ctrl flew down; keep the arrows, drop Ctrl)
    if (!raw.v) {
      for (const id of ['forward', 'back', 'left', 'right']) if (typeof raw[id] === 'string') raw[id] = [raw[id], DEFAULTS[id][1]];
      if (raw.flydown === 'ControlLeft') raw.flydown = null;
      if (raw.help === 'KeyH' && raw.mount === 'KeyH') raw.help = 'Slash';
    }
    delete raw.v;
    return clean(raw);
  } catch { return null; }
}
keys = fromBrowser() || clean(DEFAULTS);
const keepHere = () => { try { localStorage.setItem(STORE, JSON.stringify({ v: 2, ...keys })); } catch { /* private window */ } };
const save = () => { keepHere(); saver?.(keys); };

// After signing in: the account's keys win; an account with none yet takes this browser's.
export function useAccountKeys(saved, send) {
  saver = send;
  if (saved && typeof saved === 'object') { keys = clean(saved); keepHere(); }
  else { let had = false; try { had = !!localStorage.getItem(STORE); } catch { /* blocked */ } if (had) send?.(keys); }
}
export const allKeys = () => keys;

// the main key of an action (or its second one, if the main is empty), for hints like "Press E";
// while the player is on a gamepad, its button comes first
export const codeFor = (id) => { const k = keys[id]; return !k ? null : (padInUse && k[PAD_SLOT]) || k[0] || k[1] || k[PAD_SLOT] || null; };
export const codesFor = (id) => keys[id] || [null, null, null];
export const isDefault = (id) => SLOTS.every((i) => keys[id][i] === DEFAULTS[id][i]);
// the action a key does while playing (building keys only while building)
export function actionFor(code, { building = false } = {}) {
  if (!code) return null;
  for (const [id, k] of Object.entries(keys)) if (k.includes(code) && BUILD.has(id) === building) return id;
  return null;
}
// is this one of the action's keys? (for actions that share a key, such as Get on / off and Land)
export const keyIs = (code, id) => !!code && !!keys[id] && keys[id].includes(code);
// is this key held for the action? (keys = the Set of keys down)
export const isHeld = (down, id) => !!keys[id] && keys[id].some((k) => k && down.has(k));

// Who else uses this key (a clash), leaving out the action's own slot
export function clashFor(id, code, slot = 0) {
  if (!code) return null;
  for (const [other, k] of Object.entries(keys)) {
    for (const i of SLOTS) {
      if (other === id && i === slot) continue;
      if (k[i] === code && (other === id || !canShare(id, other))) return { id: other, slot: i };
    }
  }
  return null;
}
// Every key used twice: { 'action:slot': true } for each clashing slot (shown red)
export function clashes() {
  const out = {};
  for (const [id, k] of Object.entries(keys)) for (const i of SLOTS) if (k[i] && clashFor(id, k[i], i)) out[`${id}:${i}`] = true;
  return out;
}

// Put a key on one slot of an action. how: 'swap' (the other action gets your old key), 'take'
// (the other action loses it) or 'both' (keep both, a clash). Returns false for a key nobody may use
// (and for a gamepad button on a keyboard slot, or a key on the gamepad slot).
export function setKey(id, code, slot = 0, how = 'swap') {
  if (!(id in DEFAULTS) || (code && (FIXED_KEYS.includes(code) || isPad(code) !== (slot === PAD_SLOT)))) return false;
  if (code && how !== 'both') {
    let give = how === 'swap' ? keys[id][slot] : null; // (only the first clash gets your old key)
    for (let c = clashFor(id, code, slot); c; c = clashFor(id, code, slot)) { keys[c.id][c.slot] = give; give = null; }
  }
  keys[id][slot] = code || null;
  if (keys[id][0] && keys[id][0] === keys[id][1]) keys[id][1] = null;
  save();
  return true;
}
export const clearKey = (id, slot = 0) => setKey(id, null, slot);
export function resetKey(id) { keys[id] = [...DEFAULTS[id]]; save(); }
export function resetKeys(tab) {
  for (const [id, , , t] of CONTROLS) if (!tab || t === tab) keys[id] = [...DEFAULTS[id]];
  save();
}

// A mouse button as a key: the middle button and the two side buttons can be used
export const mouseCode = (button) => ({ 1: 'Mouse3', 2: 'Mouse2', 3: 'Mouse4', 4: 'Mouse5' })[button] || null;

// A key's name as printed on the keyboard (or on the gamepad)
export function keyName(code) {
  if (!code) return '—';
  if (isPad(code)) return PAD_NAMES[padStyle][Number(code.slice(3))] || `Button ${code.slice(3)}`;
  const named = { Space: 'Space', ShiftLeft: 'Shift', ShiftRight: 'Right Shift', ControlLeft: 'Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Alt', AltRight: 'Right Alt', MetaLeft: 'Cmd / Win', MetaRight: 'Right Cmd / Win', Enter: 'Enter', NumpadEnter: 'Num Enter', Backspace: 'Backspace', CapsLock: 'Caps Lock', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', PageUp: 'Page Up', PageDown: 'Page Down', Mouse2: 'Right mouse', Mouse3: 'Middle mouse', Mouse4: 'Mouse back', Mouse5: 'Mouse forward', ContextMenu: 'Menu' };
  return named[code] || code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^Numpad/, 'Num ');
}
