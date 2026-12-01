// The loading screen: shown over the closed clouds while the world gets ready behind them.
// A ring fills as each real step finishes (one notch per step), the step's name is written
// under it, and a tip about the realm changes every few seconds. It only goes away when the
// world says it is truly ready (see world.settle), so the first steps of play are smooth.

const STEPS = [
  ['self', 'Gathering your character'],
  ['world', 'Raising the land around you'],
  ['folk', 'Waking the townsfolk'],
  ['light', 'Kindling the lights'],
  ['steady', 'Steadying your view'],
];

const TIPS = [
  'A Blacksmith can merge two items of the same kind into one stronger item.',
  'Shops buy your things back for less than they sell them for.',
  'Torches light the caves. Without one, you only see what is close.',
  'Some cave routes end in rock. The true way goes deeper.',
  'Stat points stay where you put them, so choose with care.',
  'A King must be first on the server and above level 1000. Each class has only one King at a time.',
  'Copper, Silver and Gold coins are minted from the ore you mine.',
  'Monsters keep coming from a nest until it is broken.',
  'Cracked walls in hard caves can hide a secret room.',
  'Every food and drink in the realm is halal.',
  'Banks keep your coins safe and change them into notes.',
  'A hunted creature can be stripped by a Salvager for cells and hide.',
];

const R = 54, ARC = 2 * Math.PI * R;
const svg = `
<svg class="ld-ring" viewBox="0 0 140 140" aria-hidden="true">
  <circle class="ld-track" cx="70" cy="70" r="${R}"/>
  <circle class="ld-fill" cx="70" cy="70" r="${R}" stroke-dasharray="${ARC}" stroke-dashoffset="${ARC}" transform="rotate(-90 70 70)"/>
  ${STEPS.map((_, i) => {
    const a = ((i + 1) / STEPS.length) * Math.PI * 2 - Math.PI / 2; // (each notch where its step ends)
    const x = 70 + Math.cos(a) * R, y = 70 + Math.sin(a) * R;
    return `<circle class="ld-notch" data-i="${i}" cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="4.2"/>`;
  }).join('')}
  <g class="ld-star"><g transform="translate(70 70)">
    <path d="M0-30 L6-6 L30 0 L6 6 L0 30 L-6 6 L-30 0 L-6-6Z"/>
    <path class="ld-star-small" d="M0-16 L3-3 L16 0 L3 3 L0 16 L-3 3 L-16 0 L-3-3Z" transform="rotate(45)"/>
  </g></g>
</svg>`;

export function createLoading(host) {
  const el = document.createElement('div');
  el.id = 'loading-screen';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  el.innerHTML = `${svg}
    <p class="ld-name">Ascendant Realms</p>
    <p class="ld-step">Loading the realm</p>
    <p class="ld-tip"></p>`;
  host.appendChild(el);
  const fill = el.querySelector('.ld-fill');
  const notches = [...el.querySelectorAll('.ld-notch')];
  const stepEl = el.querySelector('.ld-step');
  const tipEl = el.querySelector('.ld-tip');
  let tipTimer = 0, tipAt = Math.floor(Math.random() * TIPS.length), shown = 0;

  const setTip = () => {
    tipEl.classList.remove('in');
    setTimeout(() => { tipEl.textContent = TIPS[tipAt++ % TIPS.length]; tipEl.classList.add('in'); }, 250);
  };
  const paint = (frac) => {
    shown = Math.max(shown, Math.min(1, frac)); // (the ring only ever fills forward)
    fill.setAttribute('stroke-dashoffset', String(ARC * (1 - shown)));
  };

  return {
    // `text` replaces the step's name (character creation has no world to wait for)
    open(text = 'Loading the realm') {
      shown = 0; paint(0);
      notches.forEach((n) => n.classList.remove('done', 'now'));
      stepEl.textContent = text;
      el.classList.add('open');
      setTip();
      clearInterval(tipTimer);
      tipTimer = setInterval(setTip, 4500);
    },
    // a step is under way: `frac` (0 to 1) is how far through it is
    step(key, frac = 0) {
      const i = STEPS.findIndex((s) => s[0] === key);
      if (i < 0) return;
      stepEl.textContent = STEPS[i][1];
      notches.forEach((n, k) => { n.classList.toggle('done', k < i); n.classList.toggle('now', k === i); });
      paint((i + Math.max(0, Math.min(1, frac))) / STEPS.length);
    },
    // all done: the ring closes, then the screen fades as the clouds part
    async finish() {
      notches.forEach((n) => { n.classList.add('done'); n.classList.remove('now'); });
      paint(1);
      stepEl.textContent = 'Ready';
      await new Promise((r) => setTimeout(r, 350));
      this.close();
    },
    close() {
      clearInterval(tipTimer);
      el.classList.remove('open');
    },
  };
}
