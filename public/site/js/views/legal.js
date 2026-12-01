// The game's four policies, each on its own page anyone can read (#/legal/terms, privacy, refunds,
// cookies), with who runs the game at the bottom. The same text the game shows (data/terms.mjs).
import { h } from '../dom.js';
import { address } from '../app.js';
import { DOCS, docOf, ownerLines, TERMS_VERSION, TERMS_DATE } from '../../../js/data/terms.mjs';

// [heading, [paragraph, ...]]; a paragraph starting with "• " is a point in a list
export function sections(list, level = 'h2') {
  return list.map(([heading, lines]) => {
    const out = [h(level, null, heading)];
    let points = null;
    for (const line of lines) {
      if (line.startsWith('• ')) { if (!points) out.push(points = h('ul')); points.append(h('li', null, line.slice(2))); } else { points = null; out.push(h('p', null, line)); }
    }
    return out;
  });
}

export default function legal(at) {
  const doc = docOf(at.parts[0]);
  return {
    el: h('section.page.legal', null,
      h('nav.legal-tabs', { 'aria-label': 'Policies' }, DOCS.map((d) => h('a', { href: address('legal', [d.id]), ...(d.id === doc.id ? { 'aria-current': 'page' } : {}) }, d.title))),
      h('h1', null, doc.title),
      h('p.quiet', null, `Version ${TERMS_VERSION}, ${TERMS_DATE}`),
      sections(doc.sections),
      h('section.legal-owner', { 'aria-label': 'Who runs the game' }, h('h2', null, 'Who runs the game'), ownerLines().map((l) => h('p', null, l)))),
    title: () => doc.title,
  };
}
