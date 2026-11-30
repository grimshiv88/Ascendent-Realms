// Where you are: your coordinates and the way you face, under the minimap and on the world map.
// X grows to the east, Z to the south (the map is north-up), Y is height above the sea, in metres.
// The text changes only 4 times a second, and only when it is on screen, so it costs nothing.

const POINTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
// heading 0 faces +Z (south); a bearing counts clockwise from north
export function facing(heading = 0) {
  const deg = Math.round((Math.atan2(Math.sin(heading), -Math.cos(heading)) * 180 / Math.PI + 360) % 360) % 360;
  return { deg, name: POINTS[Math.round(deg / 45) % 8] };
}
const n = (v) => String(Math.round(v || 0)).replace('-', '−');
export const xz = (p) => `X ${n(p.x)} · Z ${n(p.z)}`;
// Coordinates typed or pasted ("X 1200 · Z −340", or just two numbers, X then Z) -> { x, z } or null
export function readXZ(text) {
  const v = String(text || '').replace(/[−–]/g, '-');
  const nums = v.match(/-?\d+(\.\d+)?/g)?.map(Number) || [];
  const x = Number(v.match(/x\s*(-?[\d.]+)/i)?.[1] ?? nums[0]), z = Number(v.match(/z\s*(-?[\d.]+)/i)?.[1] ?? nums[nums.length - 1]);
  return nums.length >= 2 && Number.isFinite(x) && Number.isFinite(z) ? { x, z } : null;
}
export const where = (p) => {
  const f = facing(p.heading);
  return { line: xz(p), more: `Y ${n(p.y)} · ${f.name} ${f.deg}°` };
};

// The readout under the minimap. `shown()` is false when the minimap is hidden (indoors, caves).
export function createCoords(el, getPlayer, shown) {
  el.innerHTML = '<b></b><span></span>';
  const [a, b] = el.children;
  let on = true, text = '';
  const tick = () => {
    const vis = on && shown() && !document.hidden;
    el.hidden = !vis;
    document.body.classList.toggle('show-coords', vis);
    const p = vis && getPlayer();
    if (!p) return;
    const w = where(p), t = w.line + w.more;
    if (t === text) return;
    text = t; a.textContent = w.line; b.textContent = w.more;
  };
  const timer = setInterval(tick, 250);
  return {
    show(v) { on = v; text = ''; tick(); },
    stop() { clearInterval(timer); document.body.classList.remove('show-coords'); el.hidden = true; },
  };
}
