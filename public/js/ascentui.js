// The window of the Climbing Stone in the Tower of Ascent: begin a climb (on Floor 1, or just
// above a checkpoint you reached) and the Climbers' Board, the highest floors in the realm.
// The rules are in data/ascent.mjs.
import { ASCENT_NAME, ASCENT_RULES, startFloors, checkpointOf, floorLevel } from './data/ascent.mjs';

const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// `board` is { me: { best, rank }, top: [{ name, best }] } (or null while it loads)
export function renderAscent(el, board, { message = '', bad = false, myName = '' } = {}) {
  const best = board?.me?.best || 0;
  const starts = startFloors(best);
  const rows = !board ? '<p class="sys-hint">Reading the board…</p>'
    : !board.top.length ? '<p class="sys-hint">No one has cleared a floor yet. Be the first!</p>'
      : `<ol class="ascent-board">${board.top.map((r, i) => `<li${r.name === myName ? ' class="me"' : ''}><span>${i + 1}.</span> <b>${esc(r.name)}</b> <span>Floor ${r.best}</span></li>`).join('')}</ol>`;
  el.innerHTML = `
    <div class="system-window" role="dialog" aria-label="${ASCENT_NAME}">
      <button type="button" class="sys-close" data-close aria-label="Close">×</button>
      <div class="sys-title"><span class="sys-bang">!</span><h2>The Climbing Stone · ${ASCENT_NAME}</h2></div>
      <p class="sys-hint">${esc(ASCENT_RULES)}</p>
      <p class="sys-msg${bad ? ' bad' : ''}" role="status">${esc(message)}</p>
      <p class="sys-top">Your best: <b>${best ? `Floor ${best}` : 'none yet'}</b>${board?.me?.rank ? ` <span>·</span> No.${board.me.rank} in the realm` : ''}${checkpointOf(best) ? ` <span>·</span> checkpoint Floor ${checkpointOf(best)}` : ''}</p>
      <div class="land-actions">${starts.map((f) => `<button type="button" class="sys-button${f === 1 ? ' ghost' : ''}" data-ascent="start:${f}" ${board ? '' : 'disabled'}>Climb from Floor ${f} <span>· foes level ${floorLevel(f)}</span></button>`).join('')}</div>
      <p class="sys-top">The Climbers' Board</p>
      ${rows}
    </div>`;
}
