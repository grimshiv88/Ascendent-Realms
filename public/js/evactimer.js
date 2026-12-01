// The evacuation timer: once a Gate's boss falls the Gate starts to collapse, and a small timer at the
// top middle of the screen counts down the time left to get out by the way out (see world.js).
// The page is only touched when the shown second changes.
export function createEvacTimer(host) {
  const el = document.createElement('div');
  el.className = 'evac-timer';
  el.hidden = true;
  el.setAttribute('role', 'timer');
  el.innerHTML = '<span>Evacuate the Gate</span><b></b>';
  host.appendChild(el);
  const num = el.querySelector('b');
  let shown = -1;
  return {
    // `ms` left, or null to hide it
    set(ms) {
      if (ms == null) { if (!el.hidden) { el.hidden = true; host.classList.remove('evac-on'); shown = -1; } return; }
      const s = Math.max(0, Math.ceil(ms / 1000));
      if (el.hidden) { el.hidden = false; host.classList.add('evac-on'); }
      if (s === shown) return;
      shown = s;
      num.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
      el.classList.toggle('low', s <= 30);
    },
  };
}
