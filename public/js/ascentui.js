// The window of the Teleporter in the Lobby of the Tower of Ascent: go up to Floor 1, or to the
// floor just above any Floor Boss you have beaten, or back to the floor you were last on, and the Climbers' Board, the highest floors in
// the realm. The rules are in data/ascent.mjs.
import { ASCENT_NAME, ASCENT_RULES, startFloors, floorLevel } from './data/ascent.mjs';

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// `board` is { me: { best, rank, last }, top: [{ name, best }] } (or null while it loads)
export function renderAscent(el, board, { message = '', bad = false, myName = '' } = {}) {
  const best = board?.me?.best || 0;
  const last = board?.me?.last || 0, starts = startFloors(best, last).reverse(); // (the highest first: where most climbers want to go on from)
  const rows = !board ? '<p class="sys-hint">Reading the board…</p>'
    : !board.top.length ? '<p class="sys-hint">No one has cleared a floor yet. Be the first!</p>'
      : `<ol class="ascent-board">${board.top.map((r, i) => `<li${r.name === myName ? ' class="me"' : ''}><span>${i + 1}.</span> <b>${esc(r.name)}</b> <span>Floor ${r.best}</span></li>`).join('')}</ol>`;
  el.innerHTML = `
    <div class="system-window" role="dialog" aria-label="${ASCENT_NAME}">
      <button type="button" class="sys-close" data-close aria-label="Close">×</button>
      <div class="sys-title"><span class="sys-bang">!</span><h2>The Teleporter · ${ASCENT_NAME}</h2></div>
      <p class="sys-hint">${esc(ASCENT_RULES)}</p>
      <p class="sys-msg${bad ? ' bad' : ''}" role="status">${esc(message)}</p>
      <p class="sys-top">Highest floor cleared: <b>${best ? `Floor ${best}` : 'none yet'}</b>${board?.me?.rank ? ` <span>·</span> No.${board.me.rank} in the realm` : ''}</p>
      <div class="land-actions ascent-floors">${starts.map((f, i) => `<button type="button" class="sys-button${i ? ' ghost' : ''}" data-ascent="start:${f}" ${board ? '' : 'disabled'}>Go to Floor ${f} <span>· ${f === last ? 'where you were last · ' : ''}monsters level ${floorLevel(f)}</span></button>`).join('')}</div>
      <p class="sys-top">The Climbers' Board</p>
      ${rows}
    </div>`;
}
