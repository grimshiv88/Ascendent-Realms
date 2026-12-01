// Each device: the game works out what it runs on, starts with graphics that suit it, and keeps
// separate keys for each kind of device (two sets each), saved with the account.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kindFrom, chipStrength, startingTier, uiScaleFor } from '../public/js/data/device.mjs';
import { startKeys, useKeyDevice, useKeySet, keyDevice, useAccountKeys, setKey, codeFor, actionFor, clashes, resetKeys, codesFor, PAD_SLOT, keyName, usePad } from '../public/js/data/controls.mjs';

const UA = {
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  androidPhone: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidTab: 'Mozilla/5.0 (Linux; Android 14; SM-X910) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  xboxSeries: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox Series X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edge/131.0',
  xboxOne: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox One) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edge/131.0',
  ps5: 'Mozilla/5.0 (PlayStation 5 6.00) AppleWebKit/605.1.15 (KHTML, like Gecko)',
  ps4: 'Mozilla/5.0 (PlayStation 4 11.00) AppleWebKit/605.1.15 (KHTML, like Gecko)',
  switch: 'Mozilla/5.0 (Nintendo Switch; WifiWebAuthApplet) AppleWebKit/606.4 (KHTML, like Gecko) NF/6.0.1.15.4 NintendoBrowser/5.1.0.20393',
  deckDesktop: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  tv: 'Mozilla/5.0 (SMART-TV; Linux; Tizen 7.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/94.0.4606.31 TV Safari/537.36',
};

test('the kind of device is worked out from what the browser says', () => {
  assert.equal(kindFrom({ ua: UA.windows }), 'computer');
  assert.equal(kindFrom({ ua: UA.iphone, touch: 5, coarse: true }), 'phone');
  assert.equal(kindFrom({ ua: UA.ipad, touch: 5, coarse: true }), 'tablet'); // (an iPad says it is a Mac)
  assert.equal(kindFrom({ ua: UA.ipad, touch: 0 }), 'computer'); // (a real Mac)
  assert.equal(kindFrom({ ua: UA.androidPhone, touch: 5 }), 'phone');
  assert.equal(kindFrom({ ua: UA.androidTab, touch: 5 }), 'tablet');
  assert.equal(kindFrom({ ua: UA.xboxSeries }), 'xbox');
  assert.equal(kindFrom({ ua: UA.ps5 }), 'playstation');
  assert.equal(kindFrom({ ua: UA.switch }), 'nintendo');
  assert.equal(kindFrom({ ua: UA.deckDesktop, touch: 10, w: 1280, h: 800 }), 'steamdeck');
  assert.equal(kindFrom({ ua: UA.deckDesktop, touch: 0, w: 1920, h: 1080 }), 'computer');
  assert.equal(kindFrom({ ua: UA.tv }), 'tv');
});

test('graphics chips are sorted by strength', () => {
  assert.equal(chipStrength('ANGLE (NVIDIA, NVIDIA GeForce RTX 4080 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'top');
  assert.equal(chipStrength('ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'strong');
  assert.equal(chipStrength('ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'strong');
  assert.equal(chipStrength('ANGLE (NVIDIA, NVIDIA GeForce GTX 1050 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'fair');
  assert.equal(chipStrength('ANGLE (NVIDIA, NVIDIA GeForce MX350 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'weak');
  assert.equal(chipStrength('ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'weak');
  assert.equal(chipStrength('ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'fair');
  assert.equal(chipStrength('ANGLE (Apple, ANGLE Metal Renderer: Apple M2, Unspecified Version)'), 'strong');
  assert.equal(chipStrength('ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)'), 'top');
  assert.equal(chipStrength('ANGLE (AMD, AMD Radeon RX 7900 XTX Direct3D11 vs_5_0 ps_5_0, D3D11)'), 'top');
  assert.equal(chipStrength('Google SwiftShader'), 'weak');
  assert.equal(chipStrength('Adreno (TM) 740'), 'strong');
  assert.equal(chipStrength(''), 'fair');
});

test('each device starts on graphics that suit it', () => {
  const rtx = 'NVIDIA GeForce RTX 4070';
  assert.equal(startingTier({ kind: 'computer', gpu: rtx, mem: 8, cores: 16 }), 'ultra');
  assert.equal(startingTier({ kind: 'computer', gpu: 'NVIDIA GeForce RTX 3060', mem: 8, cores: 12 }), 'high');
  assert.equal(startingTier({ kind: 'computer', gpu: 'Intel(R) Iris(R) Xe Graphics', mem: 8, cores: 8 }), 'medium');
  assert.equal(startingTier({ kind: 'computer', gpu: 'Intel(R) UHD Graphics 620', mem: 8, cores: 4 }), 'low');
  assert.equal(startingTier({ kind: 'computer', gpu: rtx, mem: 4, cores: 4 }), 'medium'); // (short of memory)
  assert.equal(startingTier({ kind: 'computer', gpu: rtx, mem: 2 }), 'low');
  assert.equal(startingTier({ kind: 'phone', gpu: 'Apple GPU' }), 'low'); // phones always light
  assert.equal(startingTier({ kind: 'tablet', gpu: 'Adreno (TM) 740', mem: 8 }), 'medium');
  assert.equal(startingTier({ kind: 'tablet', gpu: 'Apple GPU' }), 'low');
  assert.equal(startingTier({ kind: 'xbox', ua: UA.xboxSeries }), 'high');
  assert.equal(startingTier({ kind: 'xbox', ua: UA.xboxOne }), 'medium');
  assert.equal(startingTier({ kind: 'playstation', ua: UA.ps5 }), 'high');
  assert.equal(startingTier({ kind: 'playstation', ua: UA.ps4 }), 'low');
  assert.equal(startingTier({ kind: 'nintendo' }), 'low');
  assert.equal(startingTier({ kind: 'steamdeck' }), 'medium');
  assert.ok(uiScaleFor('tv') > 1 && uiScaleFor('xbox') > 1 && uiScaleFor('computer') === 1 && uiScaleFor('phone') === 1);
});

test('a Switch pad presses with A (the right button), and Set 2 on a computer is for a touchpad', () => {
  const sw = startKeys('nintendo');
  assert.equal(sw.ui_press[PAD_SLOT], 'Pad1');
  assert.equal(sw.ui_back[PAD_SLOT], 'Pad0');
  assert.equal(sw.interact[PAD_SLOT], 'Pad1');
  const pc2 = startKeys('computer', 1);
  assert.equal(pc2.cam_left[0], 'ArrowLeft');
  assert.equal(pc2.forward[1], null); // (the arrows turn the camera there instead of walking)
  assert.equal(pc2.attack[0], 'ControlRight');
  assert.equal(startKeys('playstation', 1).cam_left[0], null); // (consoles: Set 2 starts like Set 1)
  usePad(false, 'nintendo');
  assert.equal(keyName('Pad1'), 'A');
  usePad(false, 'xbox');
  assert.equal(keyName('Pad1'), 'B');
});

test('no set of any device starts with two actions on one key', () => {
  for (const kind of ['computer', 'nintendo', 'playstation']) {
    useKeyDevice(kind);
    for (const set of [0, 1]) { useKeySet(set); resetKeys(); assert.deepEqual(clashes(), {}, `${kind} set ${set + 1}`); }
  }
  useKeyDevice('auto'); useKeySet(0);
});

test('each device keeps its own keys, and each of its two sets', () => {
  useKeyDevice('computer'); useKeySet(0); resetKeys();
  setKey('map', 'KeyJ', 0, 'take');
  assert.equal(actionFor('KeyJ'), 'map');
  // on a PlayStation the computer's change isn't there
  useKeyDevice('playstation'); useKeySet(0); resetKeys();
  assert.equal(codeFor('map'), 'KeyM');
  setKey('map', 'Pad3', PAD_SLOT, 'take');
  // Set 2 on the computer is its own too
  useKeyDevice('computer');
  assert.equal(keyDevice().kind, 'computer');
  assert.equal(actionFor('KeyJ'), 'map');
  useKeySet(1);
  assert.equal(actionFor('KeyJ'), 'mythic');
  assert.equal(actionFor('ArrowUp'), 'cam_up');
  useKeySet(0);
  assert.equal(actionFor('KeyJ'), 'map');
  useKeyDevice('playstation');
  assert.equal(codesFor('map')[PAD_SLOT], 'Pad3');
  useKeyDevice('computer'); resetKeys(); useKeyDevice('playstation'); resetKeys(); useKeyDevice('auto');
});

test('the account brings each device its keys; an old account save becomes the computer\'s Set 1', () => {
  let sent = null;
  useKeyDevice('computer'); useKeySet(0); resetKeys();
  // an account saved before devices had their own keys: one set
  const old = Object.fromEntries(Object.entries(startKeys('computer')).map(([id, k]) => [id, [...k]]));
  old.map = ['KeyJ', null, 'Pad8']; old.mythic = [null, null, null];
  useAccountKeys(old, (k) => { sent = k; });
  assert.equal(actionFor('KeyJ'), 'map');
  assert.equal(sent?.v, 3); // (sent back in the new shape)
  assert.ok(sent.book.computer.sets[0]);
  // a new-shape save with a PlayStation layout: on a PlayStation, it is used
  const ps = startKeys('playstation'); ps.jump = ['Space', null, 'Pad1']; ps.dodge = ['AltLeft', null, 'Pad0'];
  useAccountKeys({ v: 3, book: { playstation: { set: 0, sets: [ps, null] } } }, () => {});
  useKeyDevice('playstation');
  assert.equal(codesFor('jump')[PAD_SLOT], 'Pad1');
  useKeyDevice('computer');
  assert.equal(actionFor('KeyJ'), 'map'); // (the computer's own keys are still there)
  resetKeys(); useKeyDevice('playstation'); resetKeys(); useKeyDevice('auto');
});
