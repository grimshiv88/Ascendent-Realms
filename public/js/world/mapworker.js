// Paints the world map's relief away from the game (see mapterrain.mjs), so the game never waits.
// The ground is measured once; after that each new set of lands takes about a second.
import { newFields, fillRows, paintRelief, RH } from './mapterrain.mjs';

let F = null;
self.onmessage = ({ data }) => {
  if (!F) { F = newFields(); fillRows(F, 0, RH); }
  const px = paintRelief(F, data.visible);
  self.postMessage({ key: data.key, px }, [px.buffer]);
};
