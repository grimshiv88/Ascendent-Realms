// Controls: no key is fixed. Every action (closing windows, each thing the Use key does, the choices
// on pop-up cards, the forge, a gamepad working a window) can be moved to any key.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTROLS, CONTROL, USE_PARTS, PAD_ONLY, PAD_SLOT, actionFor, setKey, resetKeys, clashes, codeFor, keyIs, ownKey, useCodeFor, withKeys, keyOrName, closeKey } from '../public/js/data/controls.mjs';

test('the starting keys never clash, and every action has its own id', () => {
  resetKeys();
  assert.equal(new Set(CONTROLS.map((c) => c[0])).size, CONTROLS.length);
  assert.deepEqual(clashes(), {});
});

test('no key is fixed: Esc can move, and any action can take Esc', () => {
  resetKeys();
  assert.equal(actionFor('Escape'), 'close');
  assert.ok(setKey('close', 'Backspace', 0));
  assert.ok(keyIs('Backspace', 'close'));
  assert.equal(actionFor('Escape'), null);
  assert.ok(setKey('map', 'Escape', 1));
  assert.equal(actionFor('Escape'), 'map');
  assert.ok(closeKey({ code: 'Backspace', key: 'Backspace', target: {} }));
  assert.ok(!closeKey({ code: 'Escape', key: 'Escape', target: {} }));
  // (in a text box Esc still leaves it, whatever Close is on)
  assert.ok(closeKey({ code: 'Escape', key: 'Escape', target: { closest: () => ({}) } }));
  resetKeys();
});

test('each thing the Use key does can have its own key', () => {
  resetKeys();
  for (const part of USE_PARTS) {
    assert.equal(codeFor(part), null, `${part} starts on the Use key`);
    assert.equal(useCodeFor(part), 'KeyF');
  }
  // mounting and cutting up bodies on their own keys
  assert.ok(setKey('use_board', 'KeyG', 0, 'take'));
  assert.ok(setKey('use_body', 'KeyX', 0, 'take'));
  assert.ok(ownKey('use_board') && !ownKey('use_board', true));
  assert.equal(useCodeFor('use_board'), 'KeyG');
  assert.equal(withKeys('{key:use_body} beside it'), 'X beside it');
  // a Use part on the Use key's own key is no clash
  assert.ok(setKey('use_talk', 'KeyF', 0, 'both'));
  assert.ok(!Object.keys(clashes()).some((k) => k.startsWith('use_talk') || k.startsWith('interact')));
  resetKeys();
});

test('keys of different places may share; the same place clashes', () => {
  resetKeys();
  assert.equal(actionFor('Digit1', { ctx: 'card' }), 'pick1');
  assert.equal(actionFor('KeyQ', { ctx: 'anvil' }), 'fa_water');
  assert.equal(actionFor('KeyQ', { ctx: 'grind' }), 'fg_strop');
  assert.equal(actionFor('Pad1', { ctx: 'menu' }), 'ui_back');
  assert.equal(actionFor('Pad1'), 'dodge');
  setKey('fa_hit', 'KeyR', 0, 'both');
  assert.ok(clashes()['fa_hit:0'] && clashes()['fa_fire:0']);
  resetKeys();
});

test('gamepad-only rows take only a gamepad button', () => {
  for (const id of PAD_ONLY) {
    assert.equal(setKey(id, 'KeyK', 0), false);
    assert.ok(CONTROL[id]);
  }
  assert.ok(setKey('ui_press', 'Pad3', PAD_SLOT, 'both'));
  resetKeys();
});

test('an action with no key is named instead of shown as a blank', () => {
  resetKeys();
  assert.equal(keyOrName('hot1'), 'Hotbar slot 1 (no key)');
  assert.equal(keyOrName('map'), 'M');
});
