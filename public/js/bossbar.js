// The boss bar: when you come close to a boss (a tower's Warden, a camp's chief, a cave boss, a
// dragon...), its name, level and health show at the top middle of the screen, and go again once you
// leave it behind or it falls. The page is only touched when something on it changes.
const EVERY = 120; // ms between looks

// `find()` -> the nearest boss close to you { id, name, level, hp, maxHp }, or null
export function createBossBar(host, find) {
  const el = document.createElement('div');
  el.className = 'boss-bar';
  el.hidden = true;
  el.setAttribute('role', 'status');
  el.innerHTML = '<div class="bb-title"><b></b><span></span></div><div class="bb-track"><i></i></div><div class="bb-hp"></div>';
  host.appendChild(el);
  const nameEl = el.querySelector('b'), lvEl = el.querySelector('.bb-title span'), fill = el.querySelector('i'), hpEl = el.querySelector('.bb-hp');
  let who = null, name = '', level = -1, hp = -1, maxHp = -1;

  const timer = setInterval(() => {
    const b = find();
    if (!b) {
      if (who) { who = null; el.hidden = true; host.classList.remove('boss-near'); }
      return;
    }
    if (!who) { el.hidden = false; host.classList.add('boss-near'); }
    who = b.id;
    if (b.name !== name) nameEl.textContent = name = b.name;
    if (b.level !== level) lvEl.textContent = `Lv ${level = b.level}`;
    const h = Math.max(0, Math.ceil(b.hp));
    if (h !== hp || b.maxHp !== maxHp) {
      hp = h; maxHp = b.maxHp;
      fill.style.transform = `scaleX(${Math.min(1, hp / maxHp)})`;
      hpEl.textContent = `${hp.toLocaleString()} / ${maxHp.toLocaleString()}`;
    }
  }, EVERY);
  return { stop() { clearInterval(timer); el.remove(); host.classList.remove('boss-near'); } };
}
