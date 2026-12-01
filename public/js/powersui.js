// An admin's powers in the game (given by the owner on the Admin Board, see data/staff.mjs): a small
// crown button on the left, under the voice button, opens switches for each power the account has.
// Which ones are on is remembered in this browser.
import { GAME_POWERS } from './data/staff.mjs';
import { ORDER_KINDS, ORDER_MINS } from './data/weathercall.mjs';
import { KINDS } from './data/weather.mjs';
import { codeFor, keyName } from './data/controls.mjs';

const STORE = 'ar.powers.on';
const load = () => { try { return JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { return {}; } };
const keep = (on) => { try { localStorage.setItem(STORE, JSON.stringify(on)); } catch { /* private window */ } };
// Run fast: how many times as fast, chosen on its slider and remembered (world.js caps the speed itself)
const PACE = 'ar.powers.pace', PACE_MIN = 1.5, PACE_MAX = 10, PACE_STEP = 0.5;
const loadPace = () => { try { const v = Number(localStorage.getItem(PACE)); return v >= PACE_MIN && v <= PACE_MAX ? v : 3; } catch { return 3; } };

export function createPowers(host, have, { apply, say, weather }) {
  const list = GAME_POWERS.filter(([id]) => have.includes(id));
  if (!list.length) return null;
  const saved = load();
  const on = Object.fromEntries(list.map(([id]) => [id, !!saved[id]]));
  let pace = loadPace();
  // what the game gets: Run fast as its pace (or 0 when off)
  const state = () => ({ ...on, ...('speed' in on && { speed: on.speed ? pace : 0 }) });
  host.insertAdjacentHTML('beforeend', `
    <button type="button" class="pw-toggle" aria-label="Admin powers" aria-expanded="false" title="Admin powers">👑</button>
    <div class="pw-panel" hidden>
      <div class="pw-head"><b>Admin powers</b><button type="button" class="pw-close ghost" aria-label="Close">✕</button></div>
      ${list.map(([id, name, about]) => (id === 'weather' ? `
        <div class="pw-row pw-sky"><span><b>${name}</b><small>Where you stand, for everyone there, for ${ORDER_MINS} minutes.</small>
          <span class="pw-sky-row">${ORDER_KINDS.map((k) => `<button type="button" class="ghost" data-sky="${k}" title="${KINDS[k][0]}">${KINDS[k][1] || '☀️'}</button>`).join('')}<button type="button" class="ghost" data-sky="natural" title="Back to the land's own weather">↺</button></span></span></div>` : `
        <label class="pw-row"><input type="checkbox" data-power="${id}"${on[id] ? ' checked' : ''}><span><b>${name}</b><small>${about}</small></span></label>${id === 'speed' ? `
        <label class="pw-pace"><span>How fast</span><input type="range" data-pace min="${PACE_MIN}" max="${PACE_MAX}" step="${PACE_STEP}" value="${pace}" aria-label="How fast"><output>${pace}×</output></label>` : ''}`)).join('')}
    </div>
    <button type="button" class="pw-down" hidden aria-label="Fly down">▼</button>`);
  const $ = (s) => host.querySelector(s);
  const toggle = $('.pw-toggle'), panel = $('.pw-panel'), down = $('.pw-down');
  const setOpen = (v) => { panel.hidden = !v; toggle.setAttribute('aria-expanded', String(v)); };
  toggle.addEventListener('click', () => setOpen(panel.hidden));
  $('.pw-close').addEventListener('click', () => setOpen(false));
  // a click or tap anywhere outside the panel (and its crown button) closes it
  document.addEventListener('pointerdown', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && !toggle.contains(e.target)) setOpen(false);
  }, true);
  function show() {
    toggle.classList.toggle('on', Object.values(on).some(Boolean));
    // on touch screens a Fly down button shows while flying (the Jump button goes up)
    down.hidden = !(on.fly && matchMedia('(pointer: coarse)').matches);
    apply(state());
  }
  // the slider: the pace changes as you drag it, and switches Run fast on if it was off
  const paceIn = $('[data-pace]');
  paceIn?.addEventListener('input', () => {
    pace = Number(paceIn.value);
    paceIn.nextElementSibling.textContent = `${pace}×`;
    try { localStorage.setItem(PACE, String(pace)); } catch { /* private window */ }
    if (!on.speed) { on.speed = true; $('[data-power="speed"]').checked = true; keep(on); }
    show();
  });
  paceIn?.addEventListener('change', () => say(`Run fast: ${pace}× as fast`));
  panel.addEventListener('change', (e) => {
    const id = e.target.dataset.power;
    if (!id) return;
    on[id] = e.target.checked;
    keep(on);
    show();
    const name = list.find(([p]) => p === id)[1];
    say(`${name}: ${on[id] ? 'on' : 'off'}${id === 'speed' && on.speed ? ` (${pace}× as fast; the slider changes it)` : ''}${id === 'fly' && on.fly ? `. ${keyName(codeFor('flyup'))} to rise, ${codeFor('flydown') ? keyName(codeFor('flydown')) : `${keyName(codeFor('run'))} (pick a Fly down key in Settings → Controls)`} to go down.` : id === 'teleport' && on.teleport ? '. Open the map (M) and tap where to go.' : id === 'radar' && on.radar ? '. Tap the radar to change its range.' : id === 'reveal' && on.reveal ? '. Every hidden place is on your map (M) and minimap.' : ''}`);
  });
  panel.addEventListener('click', (e) => {
    const kind = e.target.closest('[data-sky]')?.dataset.sky;
    if (!kind) return;
    weather?.(kind);
    say(kind === 'natural' ? 'The weather is the land\'s own again' : kind === 'clear' ? 'You clear the sky' : `You call ${KINDS[kind][0].toLowerCase()}`);
  });
  const hold = (v) => (e) => { e.preventDefault(); apply(state(), v); };
  down.addEventListener('pointerdown', hold(true));
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) down.addEventListener(ev, hold(false));
  show();
  return { on: (id) => !!on[id] };
}
