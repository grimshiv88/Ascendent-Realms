// The compass bar across the top of the screen: N, NE, E... and the degrees between turn with the
// camera, and each of your map marks is a dot in its own colour, in its direction, with how far it is.
// A mark behind you sits at the nearer edge with an arrow. It works in any fog, rain or dark.
// Shown while Settings → Your map marks is "Show while moving".
// Cost: one transform per frame while turning (nothing while still), the dots' text 4 times a second.
// a heading (0 = +Z, south) as a bearing in degrees clockwise from north, not rounded
const bearing = (h) => ((Math.atan2(Math.sin(h), -Math.cos(h)) * 180) / Math.PI + 360) % 360;

const SPAN = 150; // degrees across the bar
const LABEL = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const dist = (d) => (d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(d < 100000 ? 1 : 0)} km`);

// `getView()` -> { x, z, look } (look: the way the camera faces, as a heading); `getMarks()` -> [{ id, x, z, colour, name, home }]
// (home: your family's house, drawn as a little house instead of a dot; quest: where a quest sends you, a gold "!")
export function createCompassBar(host, getView, getMarks, shown) {
  const el = document.createElement('div');
  el.className = 'compass-bar';
  el.hidden = true;
  el.setAttribute('aria-hidden', 'true');
  // the scale, drawn once from -180° to 540° so it can slide either way without a gap
  let ticks = '';
  for (let d = -180; d <= 540; d += 15) {
    const n = ((d % 360) + 360) % 360;
    ticks += n % 45 === 0 ? `<b data-d="${d + 180}" class="${n % 90 ? '' : 'main'}">${LABEL[n / 45]}</b>` : `<i data-d="${d + 180}">${n}</i>`;
  }
  el.innerHTML = `<div class="cb-scale">${ticks}</div><div class="cb-marks"></div><span class="cb-mid"></span>`;
  host.append(el);
  const scale = el.firstChild, marksEl = el.children[1];
  let k = 1, width = 0, lastLook = NaN, lastKey = '', dots = [], textAt = 0, alive = true;
  // the bar's width, told by the browser when it changes (reading clientWidth every frame made the
  // browser lay out the whole page again each frame, after the HUD's own changes)
  let seenWidth = 0;
  const sizes = typeof ResizeObserver === 'function' ? new ResizeObserver(([e]) => { seenWidth = e.contentBoxSize?.[0]?.inlineSize ?? e.contentRect.width; }) : null;
  sizes?.observe(el);

  function frame(t) {
    if (!alive) return;
    requestAnimationFrame(frame);
    const vis = shown() && !document.hidden;
    if (el.hidden === vis) { el.hidden = !vis; lastLook = NaN; }
    const v = vis && getView();
    if (!v) return;
    const w = sizes ? seenWidth : el.clientWidth;
    if (w !== width) { // (first shown, or the screen turned: lay the scale out again)
      width = w; k = width / SPAN; lastLook = NaN;
      for (const b of scale.children) b.style.left = `${b.dataset.d * k}px`;
    }
    const look = bearing(v.look);
    const marks = getMarks() || [];
    const key = marks.map((m) => `${m.id}|${m.colour}`).join(',');
    if (key !== lastKey) {
      lastKey = key;
      marksEl.innerHTML = marks.map((m) => `<span class="cb-dot${m.home ? ' home' : m.quest ? ' quest' : ''}" style="--c:${/^#[0-9a-f]{3,8}$/i.test(m.colour || '') ? m.colour : '#ffd23f'}"><i></i><small></small></span>`).join('');
      dots = [...marksEl.children];
      lastLook = NaN; textAt = 0;
    }
    const moved = !(Math.abs(look - lastLook) < 0.05);
    const texts = t - textAt > 250;
    if (!moved && !texts) return; // (standing still and looking the same way: nothing to do)
    if (moved) {
      lastLook = look;
      scale.style.transform = `translateX(${width / 2 - (look + 180) * k}px)`;
    }
    if (texts) textAt = t;
    marks.forEach((m, i) => {
      const d = dots[i];
      if (!d) return;
      const b = bearing(Math.atan2(m.x - v.x, m.z - v.z));
      let rel = ((b - look + 540) % 360) - 180;
      const edge = Math.abs(rel) > SPAN / 2 - 4;
      if (edge) rel = Math.sign(rel) * (SPAN / 2 - 4);
      d.style.transform = `translateX(${width / 2 + rel * k}px)`;
      d.classList.toggle('edge', edge);
      d.classList.toggle('left', edge && rel < 0);
      if (texts) d.lastChild.textContent = dist(Math.hypot(m.x - v.x, m.z - v.z));
    });
  }
  requestAnimationFrame(frame);
  return { stop() { alive = false; sizes?.disconnect(); el.remove(); } };
}
