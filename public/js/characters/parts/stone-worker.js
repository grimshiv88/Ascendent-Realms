// Paints Giant stone sheets off the main thread, so a new Giant never stalls the game.
import { paintStone } from './stone-paint.mjs';

self.onmessage = (e) => {
  const { id, opts } = e.data;
  const out = paintStone(opts);
  self.postMessage({ id, ...out }, [out.albedo.buffer, out.normal.buffer, out.glow.buffer]);
};
