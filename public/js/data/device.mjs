// What the game is running on: a phone, a tablet, a computer, or a console or TV with a browser.
// The kind picks the graphics the game starts with (see world/quality.js), the size of the windows
// and buttons on screen, and which saved controls are used (each kind keeps its own: see controls.mjs).
// The pure parts take what the browser says as plain values, so they can be tested.

// [kind, name shown to the player, buttons on its pad: 'xbox', 'ps' or 'nintendo']
export const DEVICE_KINDS = {
  computer: { name: 'Computer', pad: 'xbox' },
  phone: { name: 'Phone', pad: 'xbox' },
  tablet: { name: 'Tablet', pad: 'xbox' },
  playstation: { name: 'PlayStation', pad: 'ps' },
  xbox: { name: 'Xbox', pad: 'xbox' },
  nintendo: { name: 'Nintendo Switch', pad: 'nintendo' },
  steamdeck: { name: 'Steam Deck', pad: 'xbox' },
  tv: { name: 'TV', pad: 'xbox' },
};
// consoles and TVs are watched from a sofa, a few metres away
export const FAR_SCREENS = new Set(['playstation', 'xbox', 'nintendo', 'tv']);

// The kind from what the browser says: { ua, touch (touch points), coarse (only a finger to point
// with), w, h (the screen in CSS pixels) }
export function kindFrom({ ua = '', touch = 0, coarse = false, w = 0, h = 0 } = {}) {
  if (/PlayStation|PLAYSTATION/.test(ua)) return 'playstation';
  if (/Xbox/i.test(ua)) return 'xbox';
  if (/Nintendo/i.test(ua)) return 'nintendo';
  if (/Steam ?Deck|SteamOS|Valve Steam/i.test(ua)) return 'steamdeck';
  // (the Steam Deck in desktop mode says only "Linux": its 1280 by 800 touch screen gives it away)
  if (/Linux x86_64/.test(ua) && !/Android/.test(ua) && touch > 0 && Math.max(w, h) === 1280 && Math.min(w, h) === 800) return 'steamdeck';
  if (/SMART-TV|SmartTV|Tizen|Web0S|webOS|BRAVIA|NetCast|HbbTV|CrKey|Google ?TV|Android TV|AFT[A-Z]/i.test(ua)) return 'tv';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'tablet';
  if (/iPhone|iPod/.test(ua)) return 'phone';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'phone' : 'tablet';
  if (/Mobile/i.test(ua)) return 'phone';
  if (coarse) return Math.min(w, h) >= 600 ? 'tablet' : 'phone';
  return 'computer';
}

// How strong the graphics chip is, from its name (as the browser gives it): 'weak', 'fair',
// 'strong' or 'top'. Unknown chips count as fair.
export function chipStrength(gpu = '') {
  const g = String(gpu);
  if (!g) return 'fair';
  // drawn without a real graphics chip, or very old or small ones
  if (/SwiftShader|llvmpipe|softpipe|Microsoft Basic Render|Mali-[4T]|Mali-G[0-5][0-9]\b|Adreno[^0-9]*[2-5][0-9]{2}\b|PowerVR|Intel.*HD Graphics( [0-9]{3,4})?\b|GMA|GeForce (GT|MX) ?[0-9]|Radeon (R[2-5]|HD)/i.test(g)) return 'weak';
  // the best of recent years
  if (/RTX ?(30[789]0|40[6789]0|50[6789]0)|RX ?(6[89][05]0|7[789]00|79[05]0|90[67]0)|Apple M[1-9] ?(Max|Ultra)|Apple M[3-9] Pro|Radeon Pro W[67]/i.test(g)) return 'top';
  if (/RTX|GTX ?(10[6-8]0|16[5-6]0)|Titan|RX ?(5[5-9]0|5[67]00|6[0-7][05]0|7[67]00)|Arc ?A[57]|Apple M[1-9]|Radeon Pro|Quadro RTX|Adreno[^0-9]*[7-8][0-9]{2}\b|Xclipse|Mali-G7[1-9]|Mali-G[79]1[05]|Immortalis/i.test(g)) return 'strong';
  return 'fair';
}

// The graphics the game starts with for this device: 'low', 'medium', 'high' or 'ultra'
// (see world/quality.js). `mem` is the memory in GB the browser admits to (0 = it won't say),
// `cores` the processor's cores.
export function startingTier({ kind = 'computer', gpu = '', mem = 0, cores = 0, ua = '' } = {}) {
  const chip = chipStrength(gpu);
  // phones run hot and out of memory first (an iPhone crashed in the big cities): always light
  if (kind === 'phone') return 'low';
  // a tablet with a strong chip and plenty of memory can take shadows
  if (kind === 'tablet') return chip === 'strong' || chip === 'top' ? (mem >= 6 ? 'medium' : 'low') : 'low';
  if (kind === 'playstation') return /PlayStation 5/.test(ua) ? 'high' : 'low';
  if (kind === 'xbox') return /Xbox Series/i.test(ua) ? 'high' : 'medium';
  if (kind === 'nintendo' || kind === 'tv') return 'low';
  if (kind === 'steamdeck') return 'medium';
  // a computer: by its chip, held back when it is short of memory or cores
  let tier = { weak: 'low', fair: 'medium', strong: 'high', top: 'ultra' }[chip];
  if ((mem && mem <= 2) || (cores && cores <= 2)) tier = 'low';
  else if (((mem && mem <= 4) || (cores && cores <= 4)) && (tier === 'high' || tier === 'ultra')) tier = 'medium';
  return tier;
}

// The size of the windows, buttons and text on screen for this kind (1 = as drawn)
export const uiScaleFor = (kind) => (FAR_SCREENS.has(kind) ? 1.3 : kind === 'steamdeck' ? 1.15 : 1);

// ---------- in the browser ----------
// the name of the graphics chip, asked once from a small throwaway drawing surface
function chipName() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return '';
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext(); // (give the chip back at once)
    return name;
  } catch { return ''; }
}

let seen = null;
// This device, worked out once: { kind, name, gpu, mem, cores, tier, uiScale, pad }
export function thisDevice() {
  if (seen) return seen;
  if (typeof navigator === 'undefined' || typeof document === 'undefined') {
    seen = { kind: 'computer', name: DEVICE_KINDS.computer.name, gpu: '', mem: 0, cores: 0, tier: 'medium', uiScale: 1, pad: 'xbox' };
    return seen;
  }
  let coarse = false;
  try { coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches; } catch { /* old browser */ }
  const ua = navigator.userAgent || '';
  const kind = kindFrom({ ua, touch: navigator.maxTouchPoints || 0, coarse, w: screen?.width || 0, h: screen?.height || 0 });
  const gpu = chipName(), mem = Number(navigator.deviceMemory) || 0, cores = Number(navigator.hardwareConcurrency) || 0;
  seen = { kind, name: DEVICE_KINDS[kind].name, gpu, mem, cores, tier: startingTier({ kind, gpu, mem, cores, ua }), uiScale: uiScaleFor(kind), pad: DEVICE_KINDS[kind].pad };
  return seen;
}
