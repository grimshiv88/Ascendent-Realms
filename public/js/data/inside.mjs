// "Inside a body": the cutaway drawing that shows how every being of the realm works. There is no
// magic anywhere in the game: under the skin is a bone frame with built muscle on it, a Heart Gem
// that makes the power (GP), and an Element Tank whose stored fire, water, lightning and the rest
// are driven down feed lines to vents in the palms. Drawn as plain SVG text so both the game's
// Status window and the website (the Codex) show the very same picture; with a character, the
// tank's eight cells stand at that character's real levels.
import { TANK_ELEMENTS, TANK_COLOR, TANK_ICON, TANK_MAX, TANK_LOW, SOURCES, tankLevel } from './tank.mjs';

export const INSIDE_PARTS = [
  ['Heart Gem', 'In place of a heart. It makes your power, GP, and it is what a beaten creature leaves behind.'],
  ['Element Tank', 'Eight sealed cells, one for each element. Using an element takes a little from its cell.'],
  ['Feed lines', 'Pipes that carry the stored element from the tank up to the shoulders and down both arms.'],
  ['Palm vents', 'Where the element leaves the body. A staff is a longer barrel for the same vents.'],
  ['Bone frame', 'The frame everything is bolted to.'],
  ['Built muscle', 'Pulls on the frame to move it. Muscle and meat, with no organs anywhere.'],
];
export const NOT_MAGIC = 'Nothing in Ascendant Realms is magic. Every being is a machine: fire, water, lightning and the other elements are stored in a tank inside the body and driven out by the Heart Gem, the way an engine burns fuel. An Element Art is only a way of using that machine.';

const mark = (n, x, y) => `<g class="in-mark"><circle cx="${x}" cy="${y}" r="9"/><text x="${x}" y="${y + 4}" text-anchor="middle">${n}</text></g>`;
// limbs as [x1, y1, x2, y2]: upper arm, forearm, thigh, shin (left, then mirrored to the right)
const LIMBS = [[112, 100, 92, 168], [92, 168, 78, 236], [140, 236, 132, 318], [132, 318, 128, 398]];
const both = (fn) => LIMBS.map((l) => fn(l) + fn([320 - l[0], l[1], 320 - l[2], l[3]])).join('');
const line = (cls) => ([a, b, c, d]) => `<line class="${cls}" x1="${a}" y1="${b}" x2="${c}" y2="${d}"/>`;

export function insideSvg(c = null) {
  const cells = TANK_ELEMENTS.map((el, i) => {
    const h = Math.round((tankLevel(c, el) / TANK_MAX) * 46);
    const x = 121 + i * 10;
    return `<rect class="in-cell" x="${x}" y="158" width="8" height="46" rx="2"/><rect x="${x}" y="${204 - h}" width="8" height="${h}" rx="2" fill="${TANK_COLOR[el]}"/>`;
  }).join('');
  return `<svg class="inside-svg" viewBox="0 0 320 416" role="img" aria-label="A body cut open: a bone frame with muscle on it, a Heart Gem in the chest, and under it an Element Tank of eight cells with pipes running down both arms to vents in the palms.">
    <g class="in-skin"><circle cx="160" cy="48" r="28"/><path d="M146 72h28v16h-28z"/><path d="M104 88h112l-10 150H114z"/>${both(line('in-limb'))}</g>
    <g class="in-muscle">${both(line('in-m'))}<path d="M118 96c14 10 26 12 40 12M202 96c-14 10-26 12-40 12M122 216c12 8 24 10 38 10M198 216c-12 8-24 10-38 10"/></g>
    <g class="in-bone"><path d="M160 76v160"/><path d="M112 100h96"/><path d="M134 236h52"/>
      <path d="M160 112c-18-4-30 0-38 10M160 112c18-4 30 0 38 10M160 128c-20-4-32 0-40 10M160 128c20-4 32 0 40 10M160 144c-18-3-30 0-36 8M160 144c18-3 30 0 36 8"/>
      ${both(line('in-b'))}<g class="in-joint">${both(([a, b]) => `<circle cx="${a}" cy="${b}" r="4"/>`)}<circle cx="78" cy="236" r="3"/><circle cx="242" cy="236" r="3"/></g>
      <circle class="in-skull" cx="160" cy="48" r="19"/></g>
    <g class="in-pipe"><path d="M160 158v-22"/><path d="M118 172H106V112l6-12-20 68-14 62"/><path d="M202 172h12V112l-6-12 20 68 14 62"/></g>
    <g class="in-tank"><rect x="116" y="154" width="88" height="54" rx="7"/>${cells}</g>
    <g class="in-gem"><circle cx="160" cy="122" r="17"/><path d="M160 107l12 15-12 15-12-15z"/></g>
    <g class="in-vent"><circle cx="76" cy="244" r="6"/><circle cx="244" cy="244" r="6"/></g>
    ${mark(1, 192, 118)}${mark(2, 222, 196)}${mark(3, 92, 132)}${mark(4, 54, 250)}${mark(5, 118, 340)}${mark(6, 266, 150)}
  </svg>`;
}

// the whole figure: the drawing, what each number is, and the eight cells with where each one fills.
// `c` is the character (null on the website: the cells are drawn full, with no numbers).
export function insideHtml(c = null) {
  const parts = INSIDE_PARTS.map(([name, text]) => `<li><b>${name}.</b> ${text}</li>`).join('');
  const cells = TANK_ELEMENTS.map((el) => {
    const n = Math.round(tankLevel(c, el));
    return `<li class="${c && n <= TANK_LOW ? 'low' : ''}" style="--el:${TANK_COLOR[el]}"><span class="in-el">${TANK_ICON[el]} ${el}</span>${c ? `<span class="in-n">${n} / ${TANK_MAX}</span><span class="in-track"><i style="width:${n}%"></i></span>` : ''}<small>Fills ${SOURCES[el].where}.</small></li>`;
  }).join('');
  return `<div class="inside"><div class="inside-pic">${insideSvg(c)}</div>
    <div class="inside-words"><p class="inside-note">${NOT_MAGIC}</p><ol class="inside-parts">${parts}</ol></div>
    <ul class="inside-cells">${cells}</ul>
    <p class="inside-note">An empty cell fills from a bottle of that element (sold with the remedies), or by itself wherever the element is around you.</p></div>`;
}
