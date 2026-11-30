// The badge maker: put a badge together from the pieces the game offers (data/badges.mjs), like a
// crest builder. Used by the Guild window to found a guild or change its badge; it keeps the badge
// being made in `maker.draft` until it is saved.
import { SHAPES, PATTERNS, SYMBOLS, COLOURS, SCHEMES, badgeSvg, defaultBadge, colourOf } from './data/badges.mjs';

export const maker = { draft: null, tab: 'shape', editing: false };
const TABS = [['shape', 'Shape'], ['pattern', 'Pattern'], ['symbol', 'Symbol'], ['colours', 'Colours']];
const LAYERS = ['Background', 'Pattern', 'Symbol'];
const pickRandom = (list) => list[Math.floor(Math.random() * list.length)];

export function startDraft(from = null) {
  maker.draft = structuredClone(from || defaultBadge(Math.floor(Math.random() * 1000)));
  maker.tab = 'shape';
  return maker.draft;
}

// the maker itself: the badge so far, big, and the choices for the open tab
export function makerHtml() {
  const b = maker.draft || startDraft();
  const opt = (part, list) => list.map((x) => {
    const tryIt = { ...b, [part]: x.id };
    return `<button type="button" class="bm-opt${b[part] === x.id ? ' on' : ''}" data-bm-pick="${part}" data-bm-val="${x.id}" title="${x.name}" aria-label="${x.name}">${badgeSvg(tryIt, 46, x.name)}</button>`;
  }).join('');
  let choices;
  if (maker.tab === 'colours') {
    choices = `<p class="bag-hint">Ready-made schemes</p><div class="bm-grid">${SCHEMES.map((sc) => `<button type="button" class="bm-opt${sc.colors.join() === b.colors.join() ? ' on' : ''}" data-bm-scheme="${sc.id}" title="${sc.name}" aria-label="${sc.name}">${badgeSvg({ ...b, colors: sc.colors }, 46, sc.name)}</button>`).join('')}</div>`
      + LAYERS.map((layer, i) => `<p class="bag-hint">${layer}: <b>${colourOf(b.colors[i])?.name || ''}</b></p><div class="bm-swatches">${COLOURS.map((c) => `<button type="button" class="bm-swatch${b.colors[i] === c.id ? ' on' : ''}" style="background:${c.hex}" data-bm-colour="${i}" data-bm-val="${c.id}" title="${c.name}" aria-label="${layer} ${c.name}"></button>`).join('')}</div>`).join('');
  } else {
    const list = { shape: SHAPES, pattern: PATTERNS, symbol: SYMBOLS }[maker.tab];
    choices = `<div class="bm-grid">${opt(maker.tab, list)}</div>`;
  }
  return `<div class="badge-maker">
    <div class="bm-top"><div class="bm-preview">${badgeSvg(b, 112, 'Your badge')}</div>
      <div class="bm-tabs">${TABS.map(([id, name]) => `<button type="button" class="link-button${maker.tab === id ? ' on' : ''}" data-bm-tab="${id}">${name}</button>`).join('')}
      <button type="button" class="link-button" data-bm-random>🎲 Surprise me</button></div></div>
    ${choices}
  </div>`;
}

// a click inside the maker: true when it was one (the caller draws the window again)
export function makerClick(e) {
  const el = e.target.closest('[data-bm-tab],[data-bm-pick],[data-bm-colour],[data-bm-scheme],[data-bm-random]');
  if (!el) return false;
  const b = maker.draft || startDraft();
  const d = el.dataset;
  if (d.bmTab) maker.tab = d.bmTab;
  else if (d.bmPick) b[d.bmPick] = d.bmVal;
  else if (d.bmColour !== undefined) b.colors[Number(d.bmColour)] = d.bmVal;
  else if (d.bmScheme) b.colors = [...SCHEMES.find((s) => s.id === d.bmScheme).colors];
  else {
    // something new, but never a symbol or pattern lost in the background
    const scheme = pickRandom(SCHEMES);
    Object.assign(b, { shape: pickRandom(SHAPES).id, pattern: pickRandom(PATTERNS).id, symbol: pickRandom(SYMBOLS.slice(1)).id, colors: [...scheme.colors] });
  }
  return true;
}
