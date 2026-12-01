// The loading screen for the way down: shown while a cave's depths, a dungeon or a Gate's world is
// built (world.js openDepths). Not the light, cloudy screen of the realm: dark stone walls, a torch
// burning on each side, embers rising, and the place's name, its rank, how strong its monsters are,
// and a warning of what waits inside. A Gate shows its rank letter in a ring of swirling light, in
// the rank's colour, over the colours of the world beyond it.
// Everything moves with CSS only (transform and opacity), and the screen is display:none while it
// is shut, so it costs nothing outside a loading.

// the sky over a Gate's world (data/rifts.mjs WORLDS), for the glow behind its ring
const WORLD_TINT = {
  cave: '#5a3a1a', forest: '#2f5a3a', ruins: '#6a5032', desert: '#8a6a32',
  ice: '#4a6a8a', swamp: '#3e4a2e', lava: '#7a2a10', crystal: '#4a3a8a',
};
const TIPS = [
  'Light a torch (T) before you go deep: the dark hides more than rock.',
  'Not every tunnel leads down. Some go deep and end in rock.',
  'Break the nests, or their monsters keep coming.',
  'Glowing veins in the walls can be mined for ore and gems.',
  'The shaft of daylight in the first chamber takes you back up.',
  'The boss waits in the last chamber, beside its chest.',
];

export function createDungeonLoad(host = document.body) {
  document.getElementById('dungeon-load')?.remove(); // (one at a time, if the world is started again)
  const el = document.createElement('div');
  el.id = 'dungeon-load';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `
    <div class="dl-torch dl-left"><i class="dl-flame"></i><i class="dl-flame dl-inner"></i><b></b></div>
    <div class="dl-torch dl-right"><i class="dl-flame"></i><i class="dl-flame dl-inner"></i><b></b></div>
    <div class="dl-embers">${'<i></i>'.repeat(10)}</div>
    <div class="dl-card">
      <p class="dl-over"></p>
      <div class="dl-gate"><span class="dl-rank"></span></div>
      <h2 class="dl-name"></h2>
      <p class="dl-kind"></p>
      <p class="dl-level"></p>
      <p class="dl-danger"></p>
      <ul class="dl-warn"></ul>
      <div class="dl-bar"><i></i></div>
      <p class="dl-tip"></p>
    </div>`;
  host.appendChild(el);
  const $ = (s) => el.querySelector(s);
  let hideTimer = 0, openedAt = 0;
  const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

  return {
    // `info`: { gate, rank, colour, world, glow, over, name, kind, level, danger (0-4), warn: [lines] }
    // (all plain text).
    // Resolves once the screen is on show (two frames later), so the heavy building can start.
    async show(info) {
      clearTimeout(hideTimer);
      el.classList.toggle('gate', !!info.gate);
      el.style.setProperty('--dl-glow', info.glow || '#ff9a3a');
      el.style.setProperty('--dl-rank', info.colour || '#ffd04a');
      el.style.setProperty('--dl-world', WORLD_TINT[info.world] || '#2a1a10');
      $('.dl-over').textContent = info.over;
      $('.dl-rank').textContent = info.rank || '';
      $('.dl-name').textContent = info.name;
      $('.dl-kind').textContent = info.kind;
      $('.dl-level').textContent = info.level;
      const d = Math.max(0, Math.min(4, info.danger | 0));
      $('.dl-danger').innerHTML = `Danger <span class="dl-skulls">${'<i class="on">◆</i>'.repeat(d + 1)}${'<i>◆</i>'.repeat(4 - d)}</span> ${['Low', 'Fair', 'High', 'Grave', 'Deadly'][d]}`;
      $('.dl-danger').dataset.d = d;
      $('.dl-warn').replaceChildren(...(info.warn || []).map((w) => Object.assign(document.createElement('li'), { textContent: w })));
      $('.dl-tip').textContent = TIPS[Math.floor(Math.random() * TIPS.length)];
      el.classList.remove('out');
      el.classList.add('open');
      openedAt = performance.now();
      await frame(); await frame();
    },
    // the world is ready: wait until the screen has been up `least` ms (so it can be read, and the
    // first frames down there, the slow ones, are drawn behind it), then let it fade
    async hide(least = 1600) {
      await frame(); await frame();
      const left = least - (performance.now() - openedAt);
      if (left > 0) await new Promise((r) => setTimeout(r, left));
      el.classList.add('out');
      hideTimer = setTimeout(() => el.classList.remove('open', 'out'), 600);
    },
    remove() { clearTimeout(hideTimer); el.remove(); },
  };
}
