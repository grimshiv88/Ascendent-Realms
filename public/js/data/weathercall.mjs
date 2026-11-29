// Weather an admin calls (the "Call the weather" power): a ring on the map inside which it is that
// weather for a few minutes, for everyone there. Shared by the game (data/weather.mjs) and the
// game's own server (server/live/hub.js), which keeps the orders and sends them to every player.
//   { k: kind, x, z: the middle, r: metres, from, until: ms, h: the way a tornado sets off }
// 'clear' drives the weather off; a 'tornado' sets one off from the middle.
export const ORDER_KINDS = ['clear', 'rain', 'storm', 'snow', 'blizzard', 'sand', 'ash', 'fog', 'heat', 'tornado'];
export const ORDER_R = 2500;    // metres across which called weather reaches
export const ORDER_MINS = 5;    // how long it lasts unless said otherwise (30 at most)
export const ORDER_MAX = 12;    // orders standing at once, in the whole world

export function cleanOrder(o) {
  if (!o || !ORDER_KINDS.includes(o.k) || ![o.x, o.z, o.from, o.until].every(Number.isFinite) || o.until <= o.from) return null;
  return {
    k: o.k, x: Math.round(o.x), z: Math.round(o.z), r: Math.max(200, Math.min(ORDER_R, Number(o.r) || ORDER_R)),
    from: o.from, until: Math.min(o.until, o.from + 30 * 60000), h: Number.isFinite(o.h) ? o.h : 0,
  };
}
// an order to call `kind` round (x, z) for `mins` minutes from `ms`
export const makeOrder = (kind, x, z, mins = ORDER_MINS, ms = Date.now(), h = 0) => cleanOrder({ k: kind, x, z, from: ms, until: ms + Math.max(1, Math.min(30, mins)) * 60000, h });
