// Graphics quality: how much of the world is drawn, and how sharply. Phones and tablets get a
// lighter setting so they stay cool and save battery; computers can see much further.
// 'auto' picks for the device; the player can choose another in Settings.

// a phone or tablet: a touch screen with no fine pointer (mouse), or a mobile browser
export function isMobile() {
  try {
    const coarse = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
    return coarse || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  } catch { return false; }
}

// crowdFar: townsfolk, guards and monsters further than this (metres) aren't drawn or animated;
// crowdMax: and never more than this many of them at once, the nearest first (see characters/crowd.js);
// detailFar: a city's small details (window frames, rails) further than this aren't drawn;
// cityFar: whole patches of a city (120 m squares) further than this aren't drawn.
// lights: how many lamps, fires and glows near you shine at once (see lightpool.js).
// rays: how finely the sun's rays are drawn (see sunrays.js); 0 = none, which costs nothing.
// drops: the most raindrops, snowflakes or grains of sand in the air at once (see weatherfx.js).
// land: [tile distance, grid detail] rings (a tile is 256 m; trimmed 2026-11-26 so the world draws
// less far and lags less: the fog thickens to match, so the edge is never seen). The nearest two must stay 64: the land you walk on,
// and the land around it where villages, huts and monsters stand, which would float over (or sink
// into) a coarser grid
export const QUALITY = {
  low: {
    name: 'Battery saver', pixelRatio: 1, shadows: false, shadowSize: 1024, fps: 30,
    lods: [[2, 64], [3, 16], [4, 8]], veg: 1, grass: 1, grassDensity: 0.4, nearTrees: 50, fog: 0.0006, crowdFar: 45, crowdMax: 16, detailFar: 50, cityFar: 300, lights: 4, rays: 0, drops: 500,
  },
  medium: {
    name: 'Balanced', pixelRatio: 1.25, shadows: true, shadowSize: 1024, fps: 60,
    lods: [[2, 64], [3, 32], [5, 16], [8, 8]], veg: 2, grass: 1, grassDensity: 0.75, nearTrees: 90, fog: 0.00034, crowdFar: 75, crowdMax: 40, detailFar: 90, cityFar: 450, lights: 6, rays: 14, drops: 1500,
  },
  high: {
    name: 'Far view', pixelRatio: 1.5, shadows: true, shadowSize: 2048, fps: 0,
    lods: [[2, 64], [4, 32], [7, 16], [11, 8]], veg: 3, grass: 2, grassDensity: 1, nearTrees: 140, fog: 0.00022, crowdFar: 100, crowdMax: 64, detailFar: 120, cityFar: 650, lights: 8, rays: 24, drops: 3000,
  },
};

export function pickQuality(choice) {
  // 'auto': phones save battery; computers get the balanced setting (Far view is a choice in Settings)
  const key = QUALITY[choice] ? choice : isMobile() ? 'low' : 'medium';
  return { key, auto: !QUALITY[choice], ...QUALITY[key] };
}

// On Automatic, the game watches how smoothly it runs and lowers the sharpness (fewer pixels to
// draw) when frames come too slowly, then raises it again once there is room. It never goes
// below 60% of the setting's sharpness, and it waits a few seconds between changes so the picture
// doesn't flicker. Returns the new scale (1 = the setting's own sharpness).
export function createSmoothness() {
  const floor = 0.6;
  let scale = 1, frames = 0, since = 0, goodFor = 0, slowSpans = 0, graceUntil = 0;
  return {
    get scale() { return scale; },
    // start counting afresh; `grace` also ignores the next few seconds (just after the world opens,
    // the browser is still tidying up from loading and a slow moment there is no sign of lag)
    reset(grace = false) { frames = 0; since = 0; goodFor = 0; slowSpans = 0; if (grace) graceUntil = performance.now() + 5000; },
    // call once per drawn frame; `want` is the frames per second aimed for
    frame(now, want) {
      if (now < graceUntil) { since = 0; return null; }
      if (!since) { since = now; frames = 0; return null; }
      frames++;
      const span = now - since;
      if (span < 3000) return null;
      const fps = (frames * 1000) / span;
      since = now; frames = 0;
      if (span > 6000) return null; // the tab was hidden or the game paused: not a fair count
      // only lower the sharpness when it stays slow (two counts in a row), never for one hitch:
      // a lowered sharpness is what made the picture look blurry after a refresh
      if (fps < want * 0.75 && scale > floor) {
        goodFor = 0;
        if (++slowSpans < 2) return null;
        slowSpans = 0;
        scale = Math.max(floor, +(scale - 0.15).toFixed(2));
        return scale;
      }
      slowSpans = 0;
      if (fps > want * 0.95 && scale < 1) {
        goodFor += span;
        if (goodFor >= 6000) { scale = Math.min(1, +(scale + 0.15).toFixed(2)); goodFor = 0; return scale; }
      } else goodFor = 0;
      return null;
    },
  };
}
