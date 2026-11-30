// Building a bridge: stand at the edge of a canyon (or any gap) and look across. A see-through bridge
// shows from your feet to the far side, green if it can go there; pick rope, timber or stone and
// press Build. Standing on or beside one of your own bridges, you can take it down instead.
import { BRIDGE_KINDS, BRIDGE_IDS, farSide, planBridge, bridgeCost, MAX_MINE } from '../data/bridges.mjs';
import { buildBridge, GHOST } from './bridges.js';
import { money } from '../data/money.mjs';
import { actionFor, codeFor, keyName, closeKey } from '../data/controls.mjs';

const esc = (t) => String(t).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

// `opts`: { cls, coins(), known(), at() -> { x, z, heading }, mine() -> your bridges, nearMine() -> your
//   bridge here or null, build(body) -> Promise, remove(id) -> Promise, onClose() }
export function startBridgeBuild(scene, host, opts) {
  let kind = 'rope', plan = null, busy = false, msg = '', sig = '', ghost = null;
  const bar = document.createElement('div');
  bar.className = 'walkbuild';
  host.appendChild(bar);

  function drawGhost(b, ok) {
    if (ghost) { scene.remove(ghost); ghost.traverse((o) => o.isInstancedMesh && o.dispose()); }
    ghost = b ? buildBridge(b, ok ? GHOST.ok : GHOST.bad).group : null;
    if (ghost) scene.add(ghost);
  }
  function setMsg(t) { msg = t || ''; const m = bar.querySelector('.wb-msg'); if (m) m.textContent = msg; }
  // the bridge from where you stand to the far side you look at (checked a few times a second)
  function update() {
    if (busy) return;
    const a = opts.at();
    const key = `${Math.round(a.x * 2)},${Math.round(a.z * 2)},${Math.round(a.heading * 40)},${kind}`;
    if (key === sig) return;
    sig = key;
    const far = farSide(a.x, a.z, a.heading);
    if (!far) { plan = null; drawGhost(null); setMsg('Walk to the edge of a canyon and look straight across it.'); return; }
    const body = { kind, x1: a.x, z1: a.z, x2: far.x, z2: far.z };
    const r = planBridge(body, { cls: opts.cls, known: opts.known() });
    if (r.error) {
      plan = null;
      const len = Math.hypot(far.x - a.x, far.z - a.z);
      drawGhost({ ...body, y1: undefined, y2: undefined }, false);
      setMsg(r.error + (len <= BRIDGE_KINDS.stone.span && len > BRIDGE_KINDS[kind].span ? ' Try a longer kind.' : ''));
    } else {
      plan = { body, cost: r.cost, len: r.len };
      drawGhost(r.bridge, true);
      setMsg(`${BRIDGE_KINDS[kind].name}, ${Math.round(r.len)} m across: ${money(r.cost)}. Press Build.`);
    }
    draw();
  }
  function draw() {
    const known = opts.known(), own = opts.nearMine();
    const chips = BRIDGE_IDS.map((id) => {
      const k = BRIDGE_KINDS[id], locked = k.know && !known.includes(k.know);
      return `<button type="button" class="wb-chip${kind === id ? ' on' : ''}" data-bb-kind="${id}" ${locked ? 'disabled title="Discover Stone cutting first (Builder View, Discoveries)"' : `title="${esc(k.text)}"`}>${k.name} <small>up to ${k.span} m, ${money(bridgeCost(id, 1, opts.cls))}/m</small></button>`;
    }).join('');
    bar.innerHTML = `
      <div class="wb-top"><b>Build a bridge</b> <span class="wb-coins">${money(opts.coins())}</span>
        <span class="wb-level">${opts.mine().length} of ${MAX_MINE} bridges</span>
        <button type="button" class="wb-x" data-bb="close" aria-label="Stop building">×</button></div>
      <p class="wb-msg" role="status">${esc(msg)}</p>
      <div class="wb-chips">${chips}</div>
      <div class="wb-tools">
        <button type="button" class="gold-button" data-bb="build" ${plan && !busy ? '' : 'disabled'}>Build${plan ? ` for ${money(plan.cost)}` : ''} <kbd>${keyName(codeFor('b_place'))}</kbd></button>
        ${own ? `<button type="button" data-bb="remove" ${busy ? 'disabled' : ''}>Take down your ${esc(BRIDGE_KINDS[own.kind].name.toLowerCase())}</button>` : ''}
      </div>`;
  }
  async function run(job, okText) {
    busy = true; draw();
    try { await job(); setMsg(okText); drawGhost(null); plan = null; } catch (err) { setMsg(err.message); }
    busy = false; sig = ''; draw();
  }
  function act(what) {
    if (what === 'close') return stop();
    if (busy) return;
    if (what === 'build' && plan) run(() => opts.build(plan.body), 'Built! Anyone can cross it now.');
    if (what === 'remove') { const own = opts.nearMine(); if (own) run(() => opts.remove(own.id), 'Taken down.'); }
  }
  bar.addEventListener('click', (e) => {
    const k = e.target.closest('[data-bb-kind]')?.dataset.bbKind;
    if (k) { kind = k; sig = ''; draw(); return; }
    const v = e.target.closest('[data-bb]')?.dataset.bb;
    if (v) act(v);
  });
  const onKey = (e) => {
    if (e.target.closest?.('input, textarea')) return;
    const k = closeKey(e) ? 'close' : actionFor(e.code, { building: true }) === 'b_place' ? 'build' : null;
    if (!k) return;
    e.preventDefault(); e.stopImmediatePropagation();
    act(k);
  };
  window.addEventListener('keydown', onKey, true);
  function stop() {
    window.removeEventListener('keydown', onKey, true);
    drawGhost(null);
    bar.remove();
    opts.onClose?.();
  }
  let next = 0;
  draw();
  return { update(t = performance.now()) { if (t < next) return; next = t + 150; update(); }, stop };
}
