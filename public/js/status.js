// The in-game HUD and the Status Window (laid out like Mohammed's black-and-gold design).
import { aAn } from './data/words.mjs';
import { HUNGRY, hungerWord } from './data/hunger.mjs';
import { TANK_ELEMENTS, TANK_ICON, TANK_LOW, tankLevel } from './data/tank.mjs';
import { insideHtml } from './data/inside.mjs';
import { CASTLES, castleOf, KING_RETURNS_MS, CHALLENGE_ANSWER_MS } from './data/kings.mjs';
import { CONTROLS, CATEGORIES, CONTROL, PAD_SLOT, PAD_ONLY, codeFor, codesFor, keyName, keyOrName, clashes, isDefault, keyDevice, setChanged } from './data/controls.mjs';
import { DEVICE_KINDS, thisDevice, uiScaleFor } from './data/device.mjs';
const QUALITY_NAMES = { low: 'Battery saver', medium: 'Balanced', high: 'Far view', ultra: 'Finest detail' };
import {
  RACES, CLASSES, CLASS_GUIDE, ADVANCEMENTS, EVOLUTIONS, KEY_LEVELS, derivedStats, expToNext, rankFor, mayChangeForm, FORM_SWITCH_LEVEL, SPREAD_PLANS,
} from './data/game-data.mjs';
import { tabsHtml } from './bag.js';
import { lifeRows, passRows } from './idcard.js';
import { fillFlags, flagHtml, countryOptions } from './flag.js';
import { birthdateWords } from './data/birthdate.mjs';
import { uniqueAbility, uniqueTier, TIER_NAMES, rankProofs, isAppraisal, RANK_UP_MAX, TRIALS_PER_PROOF, WORK_PER_PROOF } from './data/unique.mjs';
import { ageOf, CEREMONY_AGE, PARENT_JOBS, parentAlive, visitDue } from './data/birth.mjs';
import { ageYears, MARRY_AGE, UNDYING_LEVEL, WAIT_FROM_LEVEL, DEATH_WAIT_MS, RENEW_AGE, deathWaitOff } from './data/life.mjs';
import { socialClass, SOCIAL_NAME, PERKS } from './data/standing.mjs';
// your social class and its perks (data/standing.mjs; c.social is set from the houses you keep)
const socialText = (c) => { const t = c.social || socialClass(c).tier, p = PERKS[t]; return `${SOCIAL_NAME[t]}${p.shop ? ` <small>(${p.shop}% off in shops, +${p.exp}% EXP)</small>` : ''}`; };
import { PRIVACY, privacyOf, PARTY_INVITES, partyInvitesOf, SHARE_LOCATION, shareLocationOf } from './data/social.mjs';
import { gameTime, clockText } from './data/clock.mjs';
import { SHOW_SECONDS } from './syswin.js';
import { HERE, KINDS } from './data/weather.mjs';
import { SKILLS, UPGRADE_EVERY } from './data/skills.mjs';
import { LIFE_GROUPS, LIFE_MAX, LIFE_TITLES, lifeStanding } from './data/lifeskills.mjs';
import { money } from './data/money.mjs';
import { TITLE_LIST, holdsTitle, wornTitles, MAX_WORN, progressOf as titleProgress, bonusText } from './data/titles.mjs';
import { jobOf } from './data/jobs.mjs';
import { jobLine } from './jobsui.js';
import { INJURY } from './progress.js';
import { setHtml } from './morph.js';

import { esc } from './esc.mjs';

// The ☰ menu in the top right; the letter keys open the same windows directly
let menuOpen = false;
let insideOpen = false; // (the "what is inside you" fold in Status stays as you left it across redraws)
export const toggleMenu = (open = !menuOpen) => { menuOpen = open; };

// The status card in the top left can be dragged anywhere by its grip, or hidden behind a small
// button like the chat. Where it is, and whether it's hidden, is kept in this browser.
const hudView = (() => { try { return { hidden: false, x: 0, y: 0, ...JSON.parse(localStorage.getItem('ar-hud') || '{}') }; } catch { return { hidden: false, x: 0, y: 0 }; } })();
const saveHudView = () => { try { localStorage.setItem('ar-hud', JSON.stringify(hudView)); } catch { /* private window */ } };
export function bindHud(el, redraw) {
  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-hud-hide]')) { hudView.hidden = true; saveHudView(); redraw(); }
    else if (e.target.closest('[data-hud-show]')) { hudView.hidden = false; saveHudView(); redraw(); }
  });
  el.addEventListener('pointerdown', (e) => {
    const grip = e.target.closest('[data-hud-drag]');
    if (!grip) return;
    e.preventDefault();
    const card = el.querySelector('.hud-card');
    const sx = e.clientX - hudView.x, sy = e.clientY - hudView.y;
    const move = (ev) => {
      const r = card.getBoundingClientRect();
      const baseX = r.left - hudView.x, baseY = r.top - hudView.y;
      hudView.x = Math.max(-baseX, Math.min(window.innerWidth - r.width - baseX, ev.clientX - sx));
      hudView.y = Math.max(-baseY, Math.min(window.innerHeight - r.height - baseY, ev.clientY - sy));
      el.querySelector('.hud-card').style.transform = `translate(${hudView.x}px, ${hudView.y}px)`;
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); saveHudView(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });
}

// `d` is the stats including gear; without it the base stats are shown
// `cave` is the cave you're standing in up top, if any
export function renderHud(el, c, d = derivedStats(c.stats, c.level), cave = null, portal = null) {
  const hp = Math.round(c.hp ?? d.hp);
  const need = expToNext(c.level, c.race);
  setHtml(el, `
    ${hudView.hidden ? `<button type="button" class="hud-show" data-hud-show aria-label="Show your status">👤 <b>${esc(c.name)}</b> <span>HP ${hp}</span></button>` : `<div class="hud-card" style="transform: translate(${hudView.x}px, ${hudView.y}px)">
      <div class="hud-tools"><span class="hud-grip" data-hud-drag title="Drag to move" aria-label="Drag to move">⠿</span><button type="button" class="hud-hide" data-hud-hide aria-label="Hide your status">‹</button></div>
      <p class="hud-name">${esc(c.name)} <span>LVL ${c.level} · ${rankFor(c.level)}</span></p>
      <p class="hud-clock">${(() => { const t = gameTime(); const [sky, icon] = KINDS[HERE.kind]; return `${t.night ? '🌙' : '☀️'} ${clockText(t)}${icon ? ` · ${icon} ${sky}` : ''}${t.night ? ' · Night: stay near light' : ''}`; })()}</p>
      <div class="hud-bar hp" title="HP"><span style="width:${(hp / d.hp) * 100}%"></span><b>HP ${hp} / ${d.hp}</b></div>
      <div class="hud-bar sp" title="GP: Gem Power, made by your Heart Gem and spent on skills and Element Arts"><span style="width:${((c.sp ?? d.sp) / d.sp) * 100}%"></span><b>GP ${Math.round(c.sp ?? d.sp)} / ${d.sp}</b></div>
      <div class="hud-bar fatigue" title="Fatigue: sleep (${esc(keyOrName('sleep'))}) by a fire or torch before it fills"><span style="width:${Math.min(100, c.fatigue || 0)}%"></span><b>FATIGUE ${Math.round(c.fatigue || 0)} / 100</b></div>
      <div class="hud-bar hunger${(c.hunger ?? 100) < HUNGRY ? ' low' : ''}" title="Energy: charge up before it runs out. Use a cell, a can, a battery or a Heart Gem"><span style="width:${Math.max(0, Math.min(100, c.hunger ?? 100))}%"></span><b>ENERGY ${Math.round(c.hunger ?? 100)} / 100 · ${hungerWord(c.hunger ?? 100).toUpperCase()}</b></div>
      <div class="hud-bar exp" title="EXP"><span style="width:${Math.min(100, (c.exp / need) * 100)}%"></span><b>EXP ${c.exp} / ${need}</b></div>
      ${c.injury ? `<p class="hud-injury" title="${esc(INJURY[c.injury.part].effect)}">🩹 ${INJURY[c.injury.part].name}: treat at The Green Vial</p>` : ''}
      ${c.unspentPoints ? `<button type="button" class="hud-points" data-open="status">${c.unspentPoints} Stat Points to place</button>` : ''}
      ${portal ? `<button type="button" class="hud-points portal" data-act="portal">${esc(portal.name)}: travel${codeFor('portal') ? ` (${esc(keyName(codeFor('portal')))})` : ''}</button>` : ''}
      ${cave ? `<button type="button" class="hud-points" data-open="cave">${esc(cave.name)}: about this ${cave.dungeon ? 'dungeon' : 'cave'}</button>` : ''}
    </div>`}
    <div class="hud-menu">
      <button type="button" class="menu-btn" data-menu aria-label="Menu" aria-expanded="${menuOpen}">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>
      </button>
      <div class="hud-buttons${menuOpen ? '' : ' hidden'}">
        <button type="button" data-open="status">Status <kbd>C</kbd></button>
        <button type="button" data-open="bag">Bag <kbd>I</kbd></button>
        <button type="button" data-open="map">Map <kbd>M</kbd></button>
        <button type="button" data-open="quests">Quests <kbd>Q</kbd></button>
        <button type="button" data-open="pets">Pets &amp; ships${codeFor('pets') ? ` <kbd>${esc(keyName(codeFor('pets')))}</kbd>` : ''}</button>
        ${c.secretMenu ? `<button type="button" data-open="cult">${c.secretMenu}</button>` : ''}
        <button type="button" data-open="controls">Controls${codeFor('controls') ? ` <kbd>${esc(keyName(codeFor('controls')))}</kbd>` : ''}</button>
        <button type="button" data-signout>Log out</button>
      </div>
    </div>
    </div>`);
}

// the next upgrade level that isn't an evolution
const nextUpgrade = (level) => { let l = (Math.floor(level / UPGRADE_EVERY) + 1) * UPGRADE_EVERY; while (KEY_LEVELS.includes(l)) l += UPGRADE_EVERY; return l; };

// ---------- the Skills page of the Status window: every life skill, its level and exact progress ----------
// one small line drawing per skill (drawn for this game)
const LIFE_ICONS = {
  blade: '<path d="M19 5 8.5 15.5M19 5l-1 4M19 5l-4 1M6 13l5 5M7.5 16.5l-3 3"/>',
  archery: '<path d="M5 5c9 0 14 5 14 14M5 5l14 14M5 19 16 8M16 8h-4M16 8v4"/>',
  magic: '<path d="M5 20 14.5 9.5M17 3.5v1.2M17 9.3v1.2M13.5 7h1.2M19.3 7h1.2"/><circle cx="17" cy="7" r="2.3"/>',
  hunting: '<path d="M9 4.5c-3 3-3 9.5 0 12.5 2-3 2-9.5 0-12.5zM15 4.5c3 3 3 9.5 0 12.5-2-3-2-9.5 0-12.5z"/><circle cx="8" cy="20" r="0.9"/><circle cx="16" cy="20" r="0.9"/>',
  butchery: '<path d="M3 7h13v7H8l-5-4zM16 9.5h5M13 9.3v.01"/>',
  woodcutting: '<path d="M5 20 15.5 7M12.5 5.5l5.5 5.5c2.2-2.2 2.4-5 .6-6.8s-4.3-1.2-6.1 1.3z"/>',
  mining: '<path d="M6 20 16.5 8.5M8 6c5-2 10.5 1 12 8"/>',
  farming: '<path d="M12 21V4M12 9c-2.8 0-4-1.7-4-4 2.8 0 4 1.7 4 4zM12 9c2.8 0 4-1.7 4-4-2.8 0-4 1.7-4 4zM12 14.5c-2.8 0-4-1.7-4-4 2.8 0 4 1.7 4 4zM12 14.5c2.8 0 4-1.7 4-4-2.8 0-4 1.7-4 4z"/>',
  cooking: '<path d="M5 10h14v4.5a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5zM3 10h18M9.5 6.5c0-1.3 1.2-1.3 1.2-2.8M13.5 6.5c0-1.3 1.2-1.3 1.2-2.8"/>',
  smithing: '<path d="M3 7.5h14c0 3-2.2 4.5-5 4.5v3h3v3.5H6V15h3v-3c-3 0-6-1.5-6-4.5zM17 7.5h4.5"/>',
  potions: '<path d="M9.5 3h5M10.5 3v6l-4.8 8.5A2 2 0 0 0 7.5 20.5h9a2 2 0 0 0 1.8-3L13.5 9V3M8 15h8"/>',
  trading: '<path d="M12 4v16M8.5 20h7M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/>',
  riding: '<path d="M7.5 20.5v-3.2C5.3 15.5 4 13.2 4 10.5a8 8 0 0 1 16 0c0 2.7-1.3 5-3.5 6.8v3.2h-3v-4.5c1.8-1.1 3-3.1 3-5.5a4.5 4.5 0 0 0-9 0c0 2.4 1.2 4.4 3 5.5v4.5z"/>',
  taming: '<path d="M12 12c-2.8 0-5 2.7-5 5 0 1.9 2 3 5 3s5-1.1 5-3c0-2.3-2.2-5-5-5z"/><circle cx="5.5" cy="10.5" r="1.6"/><circle cx="9.5" cy="6" r="1.6"/><circle cx="14.5" cy="6" r="1.6"/><circle cx="18.5" cy="10.5" r="1.6"/>',
  exploring: '<circle cx="12" cy="12" r="9"/><path d="m15.8 8.2-2.3 5.3-5.3 2.3 2.3-5.3zM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21"/>',
};
const num = (n) => n.toLocaleString('en');
// `open` is the skill whose details are showing
function skillsPage(c, open) {
  const all = lifeStanding(c);
  const best = all.reduce((a, b) => (b.exp > a.exp ? b : a));
  const row = (s) => {
    const full = s.level >= LIFE_MAX;
    const pct = full ? 100 : (s.into / s.need) * 100;
    const nextTitle = LIFE_TITLES[Math.floor(s.level / 10) + 1];
    const shown = open === s.id;
    return `<li class="ls${shown ? ' open' : ''}${s.exp ? '' : ' fresh'}">
      <button type="button" class="ls-head" data-life="${s.id}" aria-expanded="${shown}">
        <svg class="ls-icon" viewBox="0 0 24 24" aria-hidden="true">${LIFE_ICONS[s.id]}</svg>
        <span class="ls-name">${s.name}<small>${s.title}</small></span>
        <span class="ls-level"><small>Level</small>${s.level}</span>
        <span class="ls-gauge" role="img" aria-label="${pct.toFixed(1)}% of the way to the next level"><i style="width:${pct}%"></i></span>
        <span class="ls-exp">${full ? 'Highest level reached' : `<b>${num(s.into)}</b> / ${num(s.need)} EXP`}</span>
        <span class="ls-pct">${full ? '' : `${pct.toFixed(1)}%`}</span>
      </button>
      ${shown ? `<dl class="ls-more">
        ${full ? '' : `<div><dt>To level ${s.level + 1}</dt><dd>${num(s.need - s.into)} EXP more</dd></div>`}
        ${nextTitle ? `<div><dt>Next title</dt><dd>${nextTitle} at level ${(Math.floor(s.level / 10) + 1) * 10}</dd></div>` : ''}
        <div><dt>So far</dt><dd>${s.done(s.times)}</dd></div>
        <div><dt>EXP earned in all</dt><dd>${num(s.exp)}</dd></div>
        <div><dt>How it grows</dt><dd>${s.grows}</dd></div>
      </dl>` : ''}
    </li>`;
  };
  return `
      <h2>Skills</h2>
      <p class="ls-sum"><span>All levels together <b>${num(all.reduce((n, s) => n + s.level, 0))}</b></span><span>Best skill <b>${best.exp ? `${best.name} ${best.level}` : 'None yet'}</b></span></p>
      <p class="ls-hint">These grow by doing them, from level 1 to ${LIFE_MAX}. Touch a skill to see more.</p>
      ${LIFE_GROUPS.map(([g, title]) => `<h3 class="ls-group">${title}</h3><ul class="ls-list">${all.filter((s) => s.group === g).map(row).join('')}</ul>`).join('')}`;
}

// ---------- the Titles page: every title, how it is earned, its bonus, and the ones you wear (up to 3) ----------
// `firsts` is who holds each first title ({ id: { name, mine } }), once the server has said
const TITLE_GROUPS = [['deed', 'Earned by deeds'], ['hidden', 'Hidden'], ['first', 'Firsts of the realm (one holder each)'], ['given', 'Given by the game\'s owner']];
function titlesPage(c, firsts) {
  const worn = wornTitles(c), full = worn.length >= MAX_WORN;
  const wearing = (t) => worn.includes(t);
  const row = (t) => {
    const have = holdsTitle(c, t.id), p = titleProgress(c, t);
    // a hidden title shows nothing until its hidden quest has begun, and its name only once earned
    const secret = t.kind === 'hidden' && !have;
    const begun = !secret || p.have > 0;
    const holder = t.kind === 'first' && !have ? (firsts ? firsts[t.id]?.name || 'Nobody yet' : '...') : '';
    const pct = Math.round(p.share * 100);
    return `<li class="tt${have ? ' have' : ''}${wearing(t) ? ' worn' : ''}">
      <span class="tt-name">${secret ? '???' : esc(t.name)}<small>${begun ? esc(t.how) : 'A hidden quest nobody has told you about.'}</small></span>
      <span class="tt-bonus">${secret ? '' : esc(bonusText(t.bonus))}</span>
      ${have ? (wearing(t) ? `<button type="button" class="link-button" data-unwear-title="${t.id}">Take off</button>`
      : `<button type="button" class="gold-button small" data-wear-title="${t.id}"${full ? ` disabled title="You wear ${MAX_WORN} titles already: take one off first"` : ''}>Wear</button>`)
    : holder ? `<span class="tt-held">Held by <b>${esc(holder)}</b></span>`
      : t.kind === 'given' ? '' : begun ? `<span class="tt-gauge" role="img" aria-label="${pct}% done"><i style="width:${pct}%"></i><em>${num(p.have)} / ${num(p.goal)}</em></span>` : ''}
    </li>`;
  };
  const held = TITLE_LIST.filter((t) => holdsTitle(c, t.id)).length;
  return `
      <h2>Titles</h2>
      <p class="ls-sum"><span>Titles held <b>${held}</b> of ${TITLE_LIST.length}</span><span>Wearing <b>${worn.length}</b> of ${MAX_WORN}: <b>${worn.length ? worn.map((t) => esc(t.name)).join(', ') : 'None'}</b></span></p>
      <p class="ls-hint">Wear up to ${MAX_WORN} titles at a time. They show under your name for other players, and only the titles you wear give their bonuses. To wear another when all ${MAX_WORN} are on, take one off first.</p>
      ${TITLE_GROUPS.map(([g, name]) => `<h3 class="ls-group">${name}</h3><ul class="tt-list">${TITLE_LIST.filter((t) => t.kind === g).map(row).join('')}</ul>`).join('')}`;
}

// Small line pictures for the five main stats, drawn in the window's gold
const STAT_ICONS = {
  str: '<path d="M6 14c0-3 2-5 4-5h1V5a2 2 0 0 1 4 0v5h1a3 3 0 0 1 3 3v2c0 4-3 6-6 6h-2c-3 0-5-2-5-5z"/><path d="M11 9v3M15 10v2"/>',
  agi: '<path d="M4 20c6-1 11-6 14-14l2-2M9 15l-3-1M12 12l-3-2M15 9l-2-3"/>',
  dex: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
  sta: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-3 4.5 4.5 0 0 1 8 3c0 6-8 11-8 11z"/><path d="M8 12h2l1-2 2 4 1-2h2"/>',
  int: '<path d="M12 3a6 6 0 0 0-4 10.5V16h8v-2.5A6 6 0 0 0 12 3zM9 19h6M10 22h4"/>',
};
const MAIN_STATS = [['str', 'Strength', 'Harder blows, more HP'], ['agi', 'Agility', 'Speed and dodging'], ['dex', 'Dex', 'Aim with bows and blades'],
  ['sta', 'Stamina', 'HP, GP and long runs'], ['int', 'Intelligence', 'Element power and GP']];
// what confirming the placed points would do to HP, SP, ATK, DEF, MATK and MDEF (the gain only, as gear
// and training add the same either way)
function afterLine(c, pending) {
  const to = { ...c.stats };
  for (const [k, v] of Object.entries(pending)) to[k] += v;
  const a = derivedStats(c.stats, c.level), b = derivedStats(to, c.level);
  return ['hp', 'sp', 'atk', 'def', 'matk', 'mdef'].filter((k) => b[k] !== a[k]).map((k) => `${k.toUpperCase()} <b>+${num(b[k] - a[k])}</b>`).join(' · ') || 'no change';
}
const icon = (paths) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>`;
// a bar with its numbers on it: `kind` sets the colour, `share` is how full (0 to 1)
const gauge = (label, text, share, kind) => `<div class="st-bar st-${kind}"><span class="st-bar-name">${label}</span><span class="st-bar-track" role="img" aria-label="${label} ${text}"><i style="width:${Math.round(Math.max(0, Math.min(1, share)) * 100)}%"></i></span><span class="st-bar-num">${text}</span></div>`;

// `pending` holds Stat Points placed with the + buttons but not yet confirmed.
// `view` is which page is showing ('character', 'skills' or 'titles'), the skill opened on the Skills
// page, and who holds the first titles.
// The Character page shows your character (drawn by the caller into data-preview, as in the Bag)
// with your level, bars and stats beside it, and the rest in cards below.
export function renderStatus(el, c, pending = {}, d = derivedStats(c.stats, c.level), perks = {}, view = {}) {
  const placed = Object.values(pending).reduce((a, b) => a + b, 0);
  const left = c.unspentPoints - placed;
  const race = RACES[c.race];
  const plus = (k) => (d.bonus?.[k] ? ` <small class="sw-gear">+${d.bonus[k]} gear</small>` : '');
  const isMonster = race.side === 'monster';
  const className = ADVANCEMENTS[c.cls]?.[c.stage || 0] || CLASSES[c.cls]?.name || c.cls;
  const need = expToNext(c.level, c.race);
  const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const hp = Math.round(c.hp ?? d.hp), sp = Math.round(c.sp ?? d.sp), hunger = Math.round(c.hunger ?? 100), tired = Math.round(c.fatigue || 0);
  const raceName = `${race.name}${c.stage > 0 && EVOLUTIONS[c.race]?.[c.stage] ? ` (${esc(EVOLUTIONS[c.race][c.stage])})` : ''}`;
  const worn = wornTitles(c);
  const statRow = ([k, name, about]) => `<li class="st-stat">
      <span class="st-ico">${icon(STAT_ICONS[k])}</span>
      <span class="st-stat-name">${name}<small>${about}</small></span>
      <span class="st-stat-num">${c.stats[k]}${pending[k] ? ` <b class="sw-pending">+${pending[k]}</b>` : ''}</span>
      ${c.unspentPoints ? `<button type="button" class="sw-plus" data-add="${k}" aria-label="Add a point to ${name}" ${left > 0 ? '' : 'disabled'}>+</button>` : ''}
    </li>`;
  const tile = (k, name) => `<div class="st-tile"><small>${name}</small><b>${d[k]}</b>${plus(k)}</div>`;
  const unique = uniqueAbility(c);
  const characterPage = `
      <div class="st-top">
        <div class="st-figure">
          <div class="bag-preview st-preview" data-preview aria-label="Your character. Drag to turn it."></div>
          <div class="st-plate">
            <b class="st-name">${esc(c.name)}</b>
            <span>${raceName} · ${esc(className)}</span>
            ${worn.length ? `<span class="st-worn">${worn.map((t) => esc(t.name)).join(' · ')}</span>` : ''}
          </div>
        </div>
        <div class="st-main">
          <div class="st-level">
            <div class="st-lv"><small>LVL</small><b>${c.level}</b></div>
            <div class="st-lv-side">
              <span class="st-rank">${rankFor(c.level)}</span>
              ${gauge('EXP', `${num(c.exp)} / ${num(need)}`, c.exp / need, 'exp')}
            </div>
          </div>
          <div class="st-bars">
            ${gauge('HP', `${hp} / ${d.hp}`, hp / d.hp, 'hp')}
            ${gauge('GP', `${sp} / ${d.sp}`, sp / d.sp, 'sp')}
            ${gauge('Energy', `${hunger} · ${hungerWord(hunger)}`, hunger / 100, 'food')}
            ${gauge('Fatigue', `${tired} / 100`, tired / 100, 'tired')}
          </div>
          <p class="st-tank" title="Your Element Tank: each element you use is drawn from its cell. Open 'Element Tank and what is inside you' below for more">${TANK_ELEMENTS.map((el) => { const n = Math.round(tankLevel(c, el)); return `<span class="${n <= TANK_LOW ? 'low' : ''}">${TANK_ICON[el]} ${n}</span>`; }).join('')}</p>
          ${c.injury ? `<p class="st-injury">Injured: ${INJURY[c.injury.part].name} <small>(${c.injury.left} treatment${c.injury.left > 1 ? 's' : ''} left)</small></p>` : ''}
          <h3 class="st-h">Stats <span class="st-points${left > 0 ? ' some' : ''}">Points to place <b>${left}</b></span></h3>
          <ul class="st-stats">${MAIN_STATS.map(statRow).join('')}</ul>
          ${c.unspentPoints > 0 ? `<div class="sw-spread" role="group" aria-label="Spread your points by a plan"><span>Spread all ${num(c.unspentPoints)} for me:</span>
            ${Object.entries(SPREAD_PLANS).map(([id, p]) => `<button type="button" data-spread="${id}" title="${esc(p.text)}">${esc(p.name)}</button>`).join('')}</div>` : ''}
          ${placed ? `<p class="sw-after">After: ${afterLine(c, pending)}</p>` : ''}
          ${placed ? `<p class="sw-confirm">Points left to place: <b>${left}</b>. Points can't be taken back once confirmed.
            <button type="button" class="gold-button small" data-confirm-points>Confirm</button>
            <button type="button" class="link-button" data-reset-points>Undo</button></p>` : ''}
          <div class="st-tiles">${tile('atk', 'ATK')}${tile('def', 'DEF')}${tile('matk', 'EATK')}${tile('mdef', 'EDEF')}</div>
          <p class="st-note">HP, GP, ATK, DEF, EATK and EDEF grow from the stats above.</p>
        </div>
      </div>
      <div class="st-cards">
        <details class="st-inside" data-inside${insideOpen ? ' open' : ''}>
          <summary>Element Tank and what is inside you</summary>
          ${insideHtml(c)}
        </details>
        <section class="st-card">
          <h3>Who you are</h3>
          <dl class="st-facts">
            ${row('Race', `${raceName}${isMonster ? ` <small>(${c.form === 'humanoid' ? 'humanoid form' : 'monster form'})</small>` : ''}${isMonster ? (mayChangeForm(c) ? ` <button type="button" class="sw-form" data-form>Change to ${c.form === 'humanoid' ? 'monster' : 'humanoid'} form</button>` : ` <small>· humanoid form opens at Lv ${FORM_SWITCH_LEVEL}</small>`) : ''}`)}
            ${row('Class', esc(className))}
            ${jobOf(c) ? row('Job', esc(jobLine(jobOf(c)))) : ''}
            ${c.child ? row('Age', `${ageOf(c).toFixed(1)} <small>(the Ceremony at ${CEREMONY_AGE})</small>`) : row('Age', `${Math.floor(ageYears(c))} <small>(a year every 4 h of play${ageYears(c) < MARRY_AGE ? `; can marry at ${MARRY_AGE}` : ''})</small> <button type="button" class="sw-form" data-open-family>Family</button>`)}
            ${row('Social class', socialText(c))}
            ${(c.child?.family || c.family) ? row('Parents', (c.child?.family || c.family).parents.map((p, j) => `${esc(p.name)} <small>(${esc(PARENT_JOBS[p.job]?.name || p.job)}${parentAlive(c, j) ? '' : ', gone dark'})</small>`).join(', ')) : ''}
            ${(() => { const due = visitDue(c); return due === null ? '' : row('Visit parents', due > 0 ? `within ${Math.ceil(due / 60000)} min of play` : '<b>overdue</b>'); })()}
            ${c.neglect ? row('Record', 'Marked <small>(left parents unvisited)</small>') : ''}
            ${passRows(c, perks)}
          </dl>
        </section>
        <section class="st-card">
          <h3>Power and growth</h3>
          <dl class="st-facts">
            ${row('Unique', `<span class="sw-unique" title="${esc(unique.text)}">${esc(unique.name || c.uniqueSkill.name)}</span> <b class="u-rank u-${esc(unique.rank)}">${esc(unique.rank)}</b> <small>(${esc(TIER_NAMES[uniqueTier(c.level)])}${c.child && CLASSES[unique.fit] ? ` · suits ${esc(aAn(CLASSES[unique.fit].name))}` : ''})</small>`)}
            ${c.uniqueSkill && !isAppraisal(c) ? (() => { const p = rankProofs(c), up = c.uniqueSkill.raised || 0; return row('Rank growth', `${up} of ${RANK_UP_MAX} climbs <small title="Each climb needs one proof: a broken seal (the 2nd and 4th), ${TRIALS_PER_PROOF} guild requests at level 150+, or ${WORK_PER_PROOF} work (merging, forging, mixing, selling, quests)">· seals ${p.seals} · trials ${(c.growth?.trials || 0)} · work ${Math.round(c.growth?.work || 0)}</small>`); })() : ''}
            ${row('Elements', c.elements.join(', '))}
            ${row(isMonster ? 'Next evolution' : 'Next advancement', `??? <small>at Lv ${KEY_LEVELS.find((k) => k > c.level) ?? '—'}</small>`)}
            ${row('Next upgrade', `Lv ${nextUpgrade(c.level)} <small>(stronger, + a new skill)</small>`)}
            ${row('Death', deathWaitOff(c) ? 'You rise at once <small>(the death wait is switched off)</small>' : c.level < WAIT_FROM_LEVEL ? `You rise at once <small>(from level ${WAIT_FROM_LEVEL}, a death means ${DEATH_WAIT_MS / 60000} minutes away from the game)</small>` : c.level >= UNDYING_LEVEL ? `Undying <small>(you rise at once, unless another player's hand slays you: then ${DEATH_WAIT_MS / 60000} minutes)</small>` : `${DEATH_WAIT_MS / 60000} minutes away from the game <small>(old age too: the Beacon renews you at ${RENEW_AGE})</small>`)}
          </dl>
        </section>
        <section class="st-card">
          <h3>Record</h3>
          <dl class="st-facts">
            ${row('Coins', money(c.coins))}
            ${lifeRows(c)}
            ${row('Titles', `${worn.map((t) => `${esc(t.name)} <small>(${esc(bonusText(t.bonus))})</small>`).join(', ') || 'None worn'} <button type="button" class="sw-form" data-status-page="titles">Titles</button>`)}
            ${row('Skills', c.skills.length ? c.skills.map((id) => `<span class="st-chip">${esc(SKILLS[id]?.name || id)}</span>`).join(' ') : 'None yet')}
          </dl>
        </section>
      </div>
      <details class="sw-guide"><summary>Your class: what you can do and your goals</summary>${classGuide(c.cls)}</details>
      <section class="st-card st-privacy">
        <h3>Privacy</h3>
        <div class="sw-privacy" role="radiogroup" aria-label="Who can see your Status">
          <span>Who can see this Status:</span>
          ${Object.entries(PRIVACY).map(([id, p]) => `<button type="button" role="radio" data-privacy="${id}" aria-checked="${privacyOf(c) === id}" title="${esc(p.text)}">${p.name}</button>`).join('')}
          <small>${esc(PRIVACY[privacyOf(c)].text)}</small>
        </div>
        <div class="sw-privacy" role="radiogroup" aria-label="Who can invite you to a party">
          <span>Who can invite you to a party:</span>
          ${Object.entries(PARTY_INVITES).map(([id, p]) => `<button type="button" role="radio" data-party-invites="${id}" aria-checked="${partyInvitesOf(c) === id}" title="${esc(p.text)}">${p.name}</button>`).join('')}
          <small>${esc(PARTY_INVITES[partyInvitesOf(c)].text)}</small>
        </div>
        <div class="sw-privacy" role="radiogroup" aria-label="Who can see where you are on the map">
          <span>Who can see where you are on the map:</span>
          ${Object.entries(SHARE_LOCATION).map(([id, p]) => `<button type="button" role="radio" data-share-location="${id}" aria-checked="${shareLocationOf(c) === id}" title="${esc(p.text)}">${p.name}</button>`).join('')}
          <small>${esc(SHARE_LOCATION[shareLocationOf(c)].text)}</small>
        </div>
      </section>`;
  el.innerHTML = `
    <div class="status-window status-main" role="dialog" aria-label="Status">
      <button type="button" class="sw-close" data-close aria-label="Close">×</button>
      ${tabsHtml('status')}
      <div class="sw-pages" role="tablist" aria-label="Status pages">
        <button type="button" role="tab" data-status-page="character" aria-selected="${view.page !== 'skills' && view.page !== 'titles'}">Character</button>
        <button type="button" role="tab" data-status-page="skills" aria-selected="${view.page === 'skills'}">Skills</button>
        <button type="button" role="tab" data-status-page="titles" aria-selected="${view.page === 'titles'}">Titles</button>
      </div>
      ${view.page === 'skills' ? skillsPage(c, view.open) : view.page === 'titles' ? titlesPage(c, view.firsts) : characterPage}
    </div>`;
  fillFlags(el);
  const fold = el.querySelector('[data-inside]');
  if (fold) fold.ontoggle = () => { insideOpen = fold.open; };
}

// The account part of Settings: the email (confirmed or not), 2-step sign-in, the game's policies
// and deleting the account.
// `st` is what is going on: { msg, app: { secret, uri } while an authenticator app is being set up, code }
function accountSettings(a, st) {
  const pw = '<input name="password" type="password" autocomplete="current-password" placeholder="Your password" required>';
  // the official server this account plays on (chosen at sign-up; it can't change)
  const server = a.server ? `<p class="bag-hint">Server: <b>${esc(a.server.name)}</b> · ${esc(a.server.code)} · ${esc(a.server.region)}. You stay on this server; friends can join it with the code <b>${esc(a.server.code)}</b>.</p>` : '';
  // confirming the email is optional; turning on codes by email asks for it
  const email = a.email
    ? `<p class="bag-hint">Email: <b>${esc(a.email)}</b> · ${a.emailVerified ? 'confirmed' : 'not confirmed (optional)'}</p>
       ${a.emailVerified || !a.mail || st.twofaCode ? '' : st.verify
    ? `<form class="pw-change" data-acct="verify"><label>Code from the email <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>
         <div class="pw-buttons"><button type="submit" class="gold-button small">Confirm</button><button type="button" class="link-button" data-acct-send>Send the email again</button></div></form>`
    : '<div class="pw-buttons"><button type="button" class="link-button" data-acct-send>Confirm my email</button></div>'}`
    : '<p class="bag-hint"><b>No email yet.</b> Add one below.</p>';
  const change = `<details class="acct-more"><summary>${a.email ? 'Change email' : 'Add an email'}</summary>
      <form class="pw-change" data-acct="email"><label>New email <input name="email" type="email" autocomplete="email" required></label>
      ${a.email ? `<label>Password ${pw}</label>` : ''}<div class="pw-buttons"><button type="submit" class="gold-button small">Save email</button></div></form></details>`;
  let twofa;
  if (st.app) {
    twofa = `<p class="bag-hint">1. Install an authenticator app (Google Authenticator, Microsoft Authenticator or Authy).<br>
      2. On this phone, <a href="${esc(st.app.uri)}">open it in your authenticator app</a>. On another device, choose "Enter a setup key" in the app and type this key:</p>
      <p class="totp-key">${esc(st.app.secret.replace(/(.{4})/g, '$1 ').trim())}</p>
      <form class="pw-change" data-acct="app-confirm"><label>3. Type the 6-digit code the app shows <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>
      <div class="pw-buttons"><button type="submit" class="gold-button small">Turn it on</button><button type="button" class="link-button" data-acct-cancel>Cancel</button></div></form>`;
  } else if (a.twofa) {
    twofa = `<p class="bag-hint"><b>On</b>: signing in needs a code ${a.twofa === 'app' ? 'from your authenticator app' : 'sent to your email'} as well as the password.</p>
      <form class="pw-change" data-acct="off"><label>Password ${pw}</label><div class="pw-buttons"><button type="submit" class="gold-button small">Turn off 2-step sign-in</button></div></form>`;
  } else if (st.twofaCode) {
    // codes by email for an email not confirmed yet: the code we just sent confirms it and turns it on
    twofa = `<p class="bag-hint">We sent a code to <b>${esc(st.twofaCode)}</b>. Type it here to confirm your email and turn on 2-step sign-in. It works for 5 minutes.</p>
      <form class="pw-change" data-acct="twofa-code"><label>Code from the email <input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></label>
      <div class="pw-buttons"><button type="submit" class="gold-button small">Turn it on</button><button type="button" class="link-button" data-acct-cancel>Cancel</button></div></form>`;
  } else {
    const emailOk = a.email && a.mail;
    twofa = `<p class="bag-hint"><b>Off</b> (you only need your password to sign in). Turn it on so nobody can get in with only your password: each sign-in then also asks for a code.</p>
      <form class="pw-change" data-acct="twofa"><label>Password ${pw}</label>
      <div class="pw-buttons">${emailOk ? '<button type="submit" class="gold-button small" name="way" value="email">Codes by email</button>' : ''}<button type="submit" class="gold-button small" name="way" value="app">Authenticator app</button></div>
      ${emailOk ? '' : `<p class="bag-hint">${a.mail ? 'Codes by email need an email on your account.' : 'Codes by email can be used once the game can send emails.'}</p>`}</form>`;
  }
  const born = a.birthdate ? `<p class="bag-hint">Birth date: <b>${esc(birthdateWords(a.birthdate))}</b> (age ${a.age}). Only you can see it. If it is wrong, ask the game's owner.</p>` : '';
  return `${server}${born}<h4 class="ctl-group">Email</h4>${email}${change}
    <h4 class="ctl-group">2-step sign-in</h4>${twofa}
    <h4 class="ctl-group">Policies and your data</h4>
    <p class="bag-hint">Read the <button type="button" class="link-inline" data-terms="terms">Terms of Service</button>, <button type="button" class="link-inline" data-terms="privacy">Privacy Policy</button>, <button type="button" class="link-inline" data-terms="refunds">Refund Policy</button> or <button type="button" class="link-inline" data-terms="cookies">Cookie Policy</button>.</p>
    <details class="acct-more acct-delete"><summary>Delete my account</summary>
      <p class="bag-hint"><b>This cannot be undone.</b> Your account, character, items, coins, land, houses, pets, friends and messages are deleted straight away, and from backups within 30 days.</p>
      <form class="pw-change" data-acct="delete"><label>Password ${pw}</label>
      <label>Type your username (<b>${esc(a.username || '')}</b>) to confirm <input name="confirm" autocomplete="off" autocapitalize="off" spellcheck="false" required></label>
      <div class="pw-buttons"><button type="submit" class="danger-button small">Delete my account for good</button></div></form></details>
    ${st.code ? `<p class="preview-code">Preview only, no real email is sent here. Your code is <b>${esc(st.code)}</b></p>` : ''}
    <p class="shop-msg" role="status">${esc(st.msg || '')}</p>`;
}

// Settings → Controls: a row of icons across the top, one for each kind of action; pick one to see
// its actions and their keys. Every action has a main key and a second key, and either can be left
// empty. (The icons are drawn here, simple line pictures in the game's gold.)
const CTL_ICONS = {
  move: '<path d="M13 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM10 8l-3 5 3 1 1 6M13 8l3 4 3 1M10 8h3l-1 6 4 6"/>',
  combat: '<path d="M5 19l9-9M14 10l4-6 2 2-6 4M8 14l2 2M4 20l2-2M19 19l-9-9M10 10L6 4 4 6l6 4M16 14l-2 2M20 20l-2-2"/>',
  camera: '<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>',
  fly: '<path d="M2 14c3-1 5-4 6-8 1 3 2 5 4 6 2-1 3-3 4-6 1 4 3 7 6 8-4 0-6 2-8 5-1-2-1-3-2-3s-1 1-2 3c-2-3-4-5-8-5z"/>',
  world: '<path d="M8 13V5a1.5 1.5 0 0 1 3 0v6M11 11V4a1.5 1.5 0 0 1 3 0v7M14 11V5.5a1.5 1.5 0 0 1 3 0V14c0 4-2 7-6 7-3 0-4-1-6-4l-2-4a1.5 1.5 0 0 1 2.5-1.5L8 14"/>',
  windows: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 8h18M7 12h6M7 16h10"/>',
  build: '<path d="M14 6l4 4-9 9H5v-4zM12 8l4 4M15 3l6 6-2 2-6-6z"/>',
  admin: '<path d="M3 18h18M4 18l-1-10 5 4 4-7 4 7 5-4-1 10"/>',
  use: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="4"/>',
  choices: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h1M8 15h1M12 9h4M12 15h4"/>',
  forge: '<path d="M3 10h13l3-3v3h2v3h-5l-1 3H8l-1-3H3zM9 16l-2 5M15 16l2 5M6 21h12"/>',
  feel: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
};
// Rows of the Controls screen that can be opened or done straight from there (it took over the old
// Menu window): a window to open, or an action to do now
const OPENS = { status: 'open:status', bag: 'open:bag', shop: 'open:shop', smith: 'open:smith', quests: 'open:quests', skills: 'open:skills',
  groups: 'open:groups', map: 'open:map', rankings: 'open:rankings', settings: 'open:settings', help: 'open:help', trade: 'open:trade',
  portal: 'act:portal', land: 'act:land', sleep: 'act:sleep', tent: 'act:tent', torch: 'act:torch', builder: 'act:builder' };
const openBtn = (id) => {
  const go = OPENS[id];
  if (!go) return '';
  const [k, v] = go.split(':');
  return `<button type="button" class="ctl-go" data-${k}="${v}" title="${k === 'open' ? 'Open it now' : 'Do it now'}">${k === 'open' ? 'Open' : 'Do'}</button>`;
};
// Controls → Sensitivity: sliders for how the camera turns and sees, and the camera and mouse choices
const FEEL = [
  ['mouse', 'Mouse look speed', 10, 400, 5, '%', 'How far the camera turns when you move the mouse (or drag with it).'],
  ['touch', 'Touch look speed', 10, 400, 5, '%', 'How far the camera turns when you drag a finger on a phone or tablet.'],
  ['turn', 'Key turn speed', 30, 300, 5, '%', 'How fast left and right turn you while walking (Follow your body camera).'],
  ['pad', 'Gamepad look speed', 10, 400, 5, '%', 'How fast a gamepad\'s right stick turns the camera.'],
  ['zoom', 'Zoom speed', 20, 400, 10, '%', 'How fast the mouse wheel and the Camera closer / further keys zoom.'],
  ['fov', 'Field of view', 45, 100, 1, '°', 'How wide the camera sees. Wider shows more around you; narrower looks closer.'],
];
export const FEEL_DEFAULT = { mouse: 1, touch: 1, turn: 1, pad: 1, zoom: 1, fov: 60, invertY: false, shake: true, hudFade: true, staminaFade: true, tapDodge: true, hurtGlow: true, tapForward: 'walk', wheelHotbar: false };
// choices of more than two: [setting, name, about, [[value, label], ...]]
const FEEL_PICKS = [
  ['tapForward', 'Tap forward twice', 'What tapping forward twice quickly does (the forward key, or pushing the touch or gamepad stick forward twice).', [['walk', 'Auto-walk'], ['roll', 'Roll forward'], ['off', 'Nothing']]],
];
// the on-screen panels' choices live in Settings (not Sensitivity), so "Put sensitivity back" keeps them
export const HUD_FLAGS = ['hudFade', 'staminaFade'];
// on / off choices under the sliders: [setting, name, about, on label, off label]
const FEEL_FLAGS = [
  ['shake', 'Screen shake', 'The camera shakes a little when you land a blow or get hit.', 'On', 'Off'],
  ['hurtGlow', 'Red edge when hurt', 'The edges of the screen glow red when you take damage, and pulse softly while your health is low.', 'On', 'Off'],
  ['wheelHotbar', 'Mouse wheel', 'What scrolling the mouse wheel does in the game. On the hotbar, Ctrl + wheel still zooms.', 'Moves the hotbar', 'Zooms the camera'],
  ['tapDodge', 'Tap twice to roll', 'Tapping left, right or back twice quickly does a dodge roll that way.', 'On', 'Off'],
];
export const feelShown = (k, v) => (k === 'fov' ? `${Math.round(v)}°` : `${Math.round(v * 100)}%`);
export function cameraOptions(settings) {
  const opt = (value, title, text) => `<button type="button" class="setting-opt" data-camera="${value}" aria-pressed="${settings.camera === value}"><b>${title}</b><span>${text}</span></button>`;
  return `<h3 class="bag-sub">Camera</h3>
      <div class="setting-opts">
        ${opt('free', 'Free camera', 'You turn the camera yourself (drag the mouse, or drag on the right of the screen). Your character walks the way you push, relative to the camera.')}
        ${opt('follow', 'Follow your body', 'The camera stays behind your character. Left and right turn your body, forward walks the way you face.')}
      </div>
      <h3 class="bag-sub">Mouse</h3>
      <div class="setting-opts">
        <button type="button" class="setting-opt" data-mouse="locked" aria-pressed="${settings.mouse !== 'free'}"><b>Connected</b><span>Click the game and the mouse is captured: moving it turns the camera, clicking attacks. Esc lets it go.</span></button>
        <button type="button" class="setting-opt" data-mouse="free" aria-pressed="${settings.mouse === 'free'}"><b>Free Move</b><span>The mouse stays free, so you can click the chat and windows while you walk. Drag on the game to turn the camera.</span></button>
      </div>
      <h4 class="ctl-group">Camera follows you (Free Move, and touch screens)</h4>
      <div class="setting-opts">
        <button type="button" class="setting-opt" data-cam-follow="on" aria-pressed="${settings.camFollow !== 'off'}"><b>Follows</b><span>As you walk, the camera swings round behind your character, so it looks where you are going. Drag to look around: it comes back behind you a moment after you let go.</span></button>
        <button type="button" class="setting-opt" data-cam-follow="off" aria-pressed="${settings.camFollow === 'off'}"><b>Stays put</b><span>The camera stays where you point it until you drag it round yourself.</span></button>
      </div>`;
}
function feelPanel(settings = {}) {
  const f = { ...FEEL_DEFAULT, ...(settings.feel || {}) };
  const rows = FEEL.map(([k, name, lo, hi, step, , about]) => {
    const v = k === 'fov' ? f[k] : Math.round(f[k] * 100);
    return `<label class="feel-row"><span class="ctl-name"><b>${esc(name)}</b><small>${esc(about)}</small></span>
      <input type="range" min="${lo}" max="${hi}" step="${step}" value="${v}" data-feel="${k}" aria-label="${esc(name)}"><output data-feel-out="${k}">${feelShown(k, f[k])}</output></label>`;
  }).join('');
  return `<h3 class="bag-sub">Sensitivity</h3>
    <div class="feel-table">${rows}
      <div class="feel-row"><span class="ctl-name"><b>Invert up / down</b><small>Moving the mouse or a finger up looks down, like a plane's stick.</small></span>
        <span class="feel-flip"><button type="button" class="setting-chip" data-feel-invert="off" aria-pressed="${!f.invertY}">Normal</button><button type="button" class="setting-chip" data-feel-invert="on" aria-pressed="${!!f.invertY}">Inverted</button></span></div>
      ${FEEL_PICKS.map(([k, name, about, opts]) => `<div class="feel-row"><span class="ctl-name"><b>${esc(name)}</b><small>${esc(about)}</small></span>
        <span class="feel-flip">${opts.map(([v, label]) => `<button type="button" class="setting-chip" data-feel-pick="${k}" data-pick="${v}" aria-pressed="${f[k] === v}">${label}</button>`).join('')}</span></div>`).join('')}
      ${FEEL_FLAGS.map(([k, name, about, on, off]) => `<div class="feel-row"><span class="ctl-name"><b>${esc(name)}</b><small>${esc(about)}</small></span>
        <span class="feel-flip"><button type="button" class="setting-chip" data-feel-flag="${k}" data-flag-on="1" aria-pressed="${!!f[k]}">${on}</button><button type="button" class="setting-chip" data-feel-flag="${k}" data-flag-on="0" aria-pressed="${!f[k]}">${off}</button></span></div>`).join('')}
    </div>
    <div class="ctl-foot"><button type="button" class="link-button" data-feel-reset>Put sensitivity back</button></div>
    ${cameraOptions(settings)}`;
}
export function renderControlsWindow(el, keys = {}) {
  el.innerHTML = `
    <div class="status-window settings-window controls-window" role="dialog" aria-label="Controls">
      <button type="button" class="sw-close" data-close aria-label="Close">×</button>
      <h2>Controls</h2>
      ${deviceBar()}
      ${renderControls(keys)}
      <p class="bag-hint ctl-more"><button type="button" class="link-button" data-open="settings">Settings</button><button type="button" class="link-button" data-switch>Switch account</button></p>
    </div>`;
}
// Which device the keys are for (each keeps its own), and its two sets
function deviceBar() {
  const d = keyDevice(), found = thisDevice().kind;
  const second = d.kind === 'computer' ? 'Set 2 · touchpad' : 'Set 2';
  return `<div class="ctl-device">
      <label class="ctl-device-pick"><span>Keys for</span><select data-key-device aria-label="Which device these keys are for">
        <option value="auto"${d.picked ? '' : ' selected'}>This device: ${esc(DEVICE_KINDS[found].name)}</option>
        ${Object.entries(DEVICE_KINDS).map(([k, v]) => `<option value="${k}"${d.picked && d.kind === k ? ' selected' : ''}>${esc(v.name)}</option>`).join('')}
      </select></label>
      <span class="ctl-sets" role="group" aria-label="Key set">${[0, 1].map((n) => `<button type="button" class="setting-chip" data-key-set="${n}" aria-pressed="${d.set === n}">${n ? second : 'Set 1'}${setChanged(n) ? ' ✎' : ''}</button>`).join('')}</span>
    </div>
    <p class="bag-hint">Every kind of device keeps its own keys, saved with your account: your computer's keys stay on your computer, and a PlayStation, Xbox or Switch uses the keys you saved on one (or its usual layout the first time). Each device has two sets to swap between${codeFor('keyset') ? ` (${esc(keyName(codeFor('keyset')))})` : ''}.${d.kind === 'computer' ? ' Set 2 starts as a touchpad layout: the arrow keys turn the camera and Right Ctrl attacks.' : ''}</p>`;
}
const SLOT_NAMES = ['Key', 'Second key', 'Gamepad button'];
export function renderControls(keys = {}) {
  const tabs = CATEGORIES.filter(([id]) => id !== 'admin' || keys.admin);
  const tab = tabs.some(([id]) => id === keys.tab) ? keys.tab : 'move';
  const bad = clashes();
  const badTabs = new Set(Object.keys(bad).map((k) => CONTROL[k.split(':')[0]].tab));
  const tabRow = `<div class="ctl-tabs" role="tablist">${tabs.map(([id, name]) => `<button type="button" role="tab" class="ctl-tab${badTabs.has(id) ? ' clash' : ''}" data-ctl-tab="${id}" aria-selected="${id === tab}" title="${esc(name)}"><svg viewBox="0 0 24 24" aria-hidden="true">${CTL_ICONS[id]}</svg><span>${esc(name)}</span></button>`).join('')}</div>`;
  if (tab === 'feel') return `${tabRow}<div role="tabpanel">${feelPanel(keys.settings)}</div>`;
  const slot = (id, i) => {
    if (PAD_ONLY.has(id) && i !== PAD_SLOT) return '<span class="ctl-slot"></span>'; // (a gamepad-only row)
    const code = codesFor(id)[i], waiting = keys.binding === `${id}:${i}`;
    // a Use part with no key of its own: the Use key does it
    if (!code && !waiting && tab === 'use' && i < PAD_SLOT) return `<span class="ctl-slot"><button type="button" class="sk-key empty" data-control="${id}:${i}" aria-label="${SLOT_NAMES[i]} for ${esc(CONTROL[id].name)}: the Use key" title="No key of its own: the Use key does it">${i ? 'No key' : `Use key (${esc(keyOrName('interact'))})`}</button></span>`;
    return `<span class="ctl-slot${bad[`${id}:${i}`] ? ' clash' : ''}"><button type="button" class="sk-key${waiting ? ' waiting' : ''}${code ? '' : ' empty'}" data-control="${id}:${i}" aria-label="${SLOT_NAMES[i]} for ${esc(CONTROL[id].name)}: ${esc(code ? keyName(code) : 'none')}">${waiting ? (i === PAD_SLOT ? 'Press a button…' : 'Press a key…') : code ? esc(keyName(code)) : i === PAD_SLOT ? 'No button' : 'No key'}</button>${code && !waiting ? `<button type="button" class="ctl-x" data-control-clear="${id}:${i}" aria-label="Leave it with no key" title="Leave it with no key">×</button>` : ''}</span>`;
  };
  const rows = CONTROLS.filter((c) => c[3] === tab).map(([id, name, , , about]) => `
    <div class="ctl-row"><span class="ctl-name"><b>${esc(name)}</b>${about ? `<small>${esc(about)}</small>` : ''}</span>${openBtn(id)}${slot(id, 0)}${slot(id, 1)}${slot(id, PAD_SLOT)}
      <button type="button" class="ctl-undo" data-control-default="${id}" aria-label="Back to the first key" title="Back to the first key"${isDefault(id) ? ' disabled' : ''}>↺</button></div>`).join('');
  const skills = tab === 'combat' && keys.skillBar?.length ? `<h4 class="ctl-group">Skill bar</h4><div class="ctl-table">${keys.skillBar.map((b) => `
    <div class="ctl-row"><span class="ctl-name"><b>${esc(SKILLS[b.id]?.icon || '')} ${esc(SKILLS[b.id]?.name || b.id)}</b></span><span class="ctl-slot"><button type="button" class="sk-key${b.key ? '' : ' empty'}" data-open="skills">${b.key ? esc(keyName(b.key)) : 'No key'}</button></span></div>`).join('')}</div>
    <p class="bag-hint">Skill keys are changed in the Skills window (tap a key to go there).</p>` : '';
  const c = keys.clash;
  const ask = c ? `<div class="ctl-ask" role="alertdialog" aria-label="That key is taken">
      <p><b>${esc(keyName(c.code))}</b> is already on <b>${esc(c.skill ? `your skill ${SKILLS[c.skill]?.name || c.skill}` : CONTROL[c.other].name)}</b>.</p>
      <div class="ctl-ask-btns">
        ${c.skill ? '' : `<button type="button" class="gold-button" data-clash="swap">Swap them</button>`}
        <button type="button" class="${c.skill ? 'gold-button' : 'ghost'}" data-clash="take">Take it (${c.skill ? 'the skill' : esc(CONTROL[c.other].name)} gets no key)</button>
        ${c.skill ? '' : '<button type="button" class="ghost" data-clash="both">Keep both on it</button>'}
        <button type="button" class="ghost" data-clash="cancel">Cancel</button>
      </div></div>` : '';
  return `${tabRow}
    <p class="bag-hint">Click a key, then press the key (or mouse side button) you want; click it again to give up. × leaves it with no key, ↺ puts it back. No key is fixed: even Close (Esc) can be moved. Every window also has its ×, and ☰ opens the menu.</p>
    ${tab === 'use' ? `<p class="bag-hint">The Use key (${esc(keyOrName('interact'))}) does all of these, whichever is in front of you, and the prompt on screen says which. Give one its own key and that key does it instead; the Use key then leaves it alone.</p>` : ''}
    ${tab === 'choices' ? '<p class="bag-hint">The numbered choices on small pop-up cards: a hunted creature\'s wreck, trophies, and seeds to plant.</p>' : ''}
    ${tab === 'forge' ? '<p class="bag-hint">Only at the anvil and the grinding wheel, so they may share keys with the rest of the game.</p>' : ''}
    <p class="bag-hint">🎮 The third box is for a gamepad (Xbox, PlayStation, Switch and others): click it, then press the button you want. The left stick moves you and the right stick turns the camera. In a window the D-pad or left stick moves between buttons, ${esc(keyName(codesFor('ui_press')[PAD_SLOT]))} presses, ${esc(keyName(codesFor('ui_back')[PAD_SLOT]))} closes and the right stick scrolls.</p>
    ${ask}
    <p class="shop-msg" role="status">${esc(keys.message || '')}${Object.keys(bad).length ? `${keys.message ? ' ' : ''}<span class="ctl-warn">Keys in red are on two actions at once.</span>` : ''}</p>
    <div class="ctl-table" role="tabpanel">${rows}</div>
    ${skills}
    <div class="ctl-foot"><button type="button" class="link-button" data-controls-reset="${tab}">Put this tab's keys back</button><button type="button" class="link-button" data-controls-reset="">Put every key back</button></div>`;
}

// Player settings, kept in this browser
// a choice kept in settings.feel (true = fades): the same buttons the Sensitivity flags use
const hudOpt = (settings, k, on, title, text) => `<button type="button" class="setting-opt" data-feel-flag="${k}" data-flag-on="${on ? 1 : 0}" aria-pressed="${(settings.feel?.[k] !== false) === on}"><b>${title}</b><span>${esc(text)}</span></button>`;
const sysSeconds = (settings) => Math.max(SHOW_SECONDS.min, Math.min(SHOW_SECONDS.max, Number(settings.sysWinSec) || SHOW_SECONDS.start));
export function renderSettings(el, settings, accounts = null, cloud = false, passwordMsg = '', keys = {}) {
  el.innerHTML = `
    <div class="status-window settings-window" role="dialog" aria-label="Settings">
      <button type="button" class="sw-close" data-close aria-label="Close">×</button>
      <h2>Settings</h2>
      <h3 class="bag-sub">Tutorial</h3>
      <div class="setting-opts">
        <button type="button" class="setting-opt" data-tutorial-replay><b>Play the tutorial again</b><span>The step-by-step guide for new players, with arrows to where to go. Skip it any time.</span></button>
      </div>
      <h3 class="bag-sub">View</h3>
      <div class="setting-opts">
        <button type="button" class="setting-opt" data-view="third" aria-pressed="${settings.view !== 'first'}"><b>Third person</b><span>The camera is behind your character, so you see yourself and what is around you.</span></button>
        <button type="button" class="setting-opt" data-view="first" aria-pressed="${settings.view === 'first'}"><b>First person</b><span>You see through your character's eyes, with your arms and weapon in front of you. Look down to see your body.</span></button>
      </div>
      <p class="bag-hint">Switch any time with ${esc(keyName(codeFor('view')))}, or scroll all the way in for first person and back out for third.</p>
      <h3 class="bag-sub">Your map marks</h3>
      <div class="setting-opts">
        <button type="button" class="setting-opt" data-marks="world" aria-pressed="${settings.marks !== 'map'}"><b>Show while moving</b><span>Each place you mark (📍) has a pillar of light in the world with its name and distance, a dot on the compass bar at the top of the screen, and shows on the minimap.</span></button>
        <button type="button" class="setting-opt" data-marks="map" aria-pressed="${settings.marks === 'map'}"><b>Only on the map</b><span>Your marks show only when you open the world map (${esc(keyOrName('map'))}). No pillars of light, no compass bar, nothing on the minimap.</span></button>
      </div>
      <h3 class="bag-sub">Coordinates</h3>
      <div class="setting-opts">
        <button type="button" class="setting-opt" data-coords="on" aria-pressed="${settings.coords !== 'off'}"><b>Show coordinates</b><span>Under the minimap: X (east), Z (south), Y (height above the sea) and the way you face. The world map shows them too.</span></button>
        <button type="button" class="setting-opt" data-coords="off" aria-pressed="${settings.coords === 'off'}"><b>Hide coordinates</b><span>A cleaner screen. The world map still shows where you are.</span></button>
      </div>
      <h3 class="bag-sub">Awakening rings</h3>
      <div class="setting-opts">
        <button type="button" class="setting-opt" data-awaken-rings="on" aria-pressed="${settings.awakenRings !== 'off'}"><b>Show my rings</b><span>Each Awakening Trial you pass puts one ring of light round your body, in your Unique Skill's element colour. Other players always see them.</span></button>
        <button type="button" class="setting-opt" data-awaken-rings="off" aria-pressed="${settings.awakenRings === 'off'}"><b>Hide my rings</b><span>Your own screen only: other players still see your rings, and your Awakenings keep all their power.</span></button>
      </div>
      <h3 class="bag-sub">Graphics</h3>
      <div class="setting-opts">
        ${[['auto', 'Automatic', `Picks for your device (${QUALITY_NAMES[settings.graphicsNow] || 'Balanced'} on this ${esc(DEVICE_KINDS[thisDevice().kind].name.toLowerCase())}), draws a little less sharply for a while if the game starts to lag, and comes down a step by itself if it keeps lagging.`],
          ['low', 'Battery saver', 'For phones, tablets and older consoles: shorter view, no shadows or sun rays, fewer far townsfolk and details, 30 frames a second. Keeps the device cooler and smooth.'],
          ['medium', 'Balanced', 'Shadows, sun rays and a medium view distance.'],
          ['high', 'Far view', 'For gaming computers and the new consoles: sharp, with distant land, trees and grass drawn much further.'],
          ['ultra', 'Finest detail', 'For the strongest computers: the sharpest picture, the finest shadows, thicker grass, more lamps lit at once, more townsfolk and the furthest view.']]
          .map(([v, title, text]) => `<button type="button" class="setting-opt" data-graphics="${v}" aria-pressed="${(settings.graphics || 'auto') === v}"><b>${title}</b><span>${esc(text)}</span></button>`).join('')}
      </div>
      <h3 class="bag-sub">Size of windows and text</h3>
      <div class="ui-sizes">
        ${[['auto', `Automatic (${Math.round(uiScaleFor(thisDevice().kind) * 100)}%)`], ['1', 'Normal'], ['1.15', 'Large'], ['1.3', 'Larger'], ['1.5', 'Largest']]
          .map(([v, title]) => `<button type="button" class="setting-chip" data-ui-size="${v}" aria-pressed="${String(settings.uiSize || 'auto') === v}">${title}</button>`).join('')}
      </div>
      <p class="bag-hint">The windows, buttons and text on screen. Automatic makes them bigger on a TV or console, which you watch from further away.</p>
      <h3 class="bag-sub">Sound</h3>
      <div class="setting-opts">
        <button type="button" class="setting-opt" data-sound="on" aria-pressed="${settings.sound !== 'off'}"><b>Weather sounds on</b><span>Rain, wind, hail, thunder, a tornado's roar, rockslides and falling trees. Sound effects only: the game has no music.</span></button>
        <button type="button" class="setting-opt" data-sound="off" aria-pressed="${settings.sound === 'off'}"><b>Silent</b><span>The game makes no sound.</span></button>
      </div>
      <h3 class="bag-sub">Status panel on screen</h3>
      <div class="setting-opts">
        ${hudOpt(settings, 'hudFade', false, 'Always show it', 'Your name, level, the day and weather, HP, GP, Fatigue, Energy and EXP stay in the corner all the time.')}
        ${hudOpt(settings, 'hudFade', true, 'Fade when not needed', 'The panel fades away while you are calm, and comes back in a fight, when your health or GP changes, or when something needs you (low bars, an injury, points to place). Point at it or tap it to see it.')}
      </div>
      <h3 class="bag-sub">Stamina bar</h3>
      <div class="setting-opts">
        ${hudOpt(settings, 'staminaFade', false, 'Always show it', 'The small green bar under your character stays on screen, even when it is full.')}
        ${hudOpt(settings, 'staminaFade', true, 'Hide it when full', 'It only shows while you are using stamina (a dodge roll) and refilling.')}
      </div>
      <h3 class="bag-sub">Skill bar on screen</h3>
      <div class="setting-opts">
        <button type="button" class="setting-opt" data-skillbar="on" aria-pressed="${settings.skillBar !== 'off'}"><b>Show the skill bar</b><span>Your ready skills as buttons at the bottom of the screen, to tap or click.</span></button>
        <button type="button" class="setting-opt" data-skillbar="off" aria-pressed="${settings.skillBar === 'off'}"><b>Hide the skill bar</b><span>No skill buttons on the screen. Every skill still works with its key (keys are set in Skills, K).</span></button>
      </div>
      <h3 class="bag-sub">Messages</h3>
      <div class="feel-table">
        <label class="feel-row"><span class="ctl-name"><b>Blue system windows</b><small>How long a level up, upgrade, new title or hidden quest window stays on screen. Tap one to close it sooner.</small></span>
          <input type="range" min="${SHOW_SECONDS.min}" max="${SHOW_SECONDS.max}" step="1" value="${sysSeconds(settings)}" data-syswin-time aria-label="Blue system windows, seconds"><output data-syswin-out>${sysSeconds(settings)} s</output></label>
      </div>
      <h3 class="bag-sub">Camera, mouse and sensitivity</h3>
      <p class="bag-hint">The camera, the mouse, how fast they turn, invert and field of view are in Controls → Sensitivity.</p>
      <button type="button" class="gold-button" data-open="controls" data-ctl-tab="feel">Sensitivity</button>
      <h3 class="bag-sub">Controls</h3>
      <p class="bag-hint">Put any action on any key, give it a second key, or leave it with no key. Every window can be opened from there too.</p>
      <button type="button" class="gold-button" data-open="controls" data-ctl-tab="move">Change keys</button>
      ${keys.prayer ? `<h3 class="bag-sub">Prayer times</h3>
      <p class="bag-hint">The game pauses for every prayer, from 10 minutes before the Iqama until 10 minutes after it (10 minutes after the Athan, but 5 minutes before it for Maghrib). Times for: <b>${esc(keys.prayer)}</b></p>
      <button type="button" class="gold-button small" data-prayer-setup>Change where I am</button>` : ''}
      <h3 class="bag-sub">Account</h3>
      ${keys.country !== undefined ? `<label class="country-setting">Where you are from <small>(its flag is on your ID)</small><span class="country-field"><select data-country>${countryOptions(keys.country || '')}</select><span data-country-flag>${flagHtml(keys.country)}</span></span></label>` : ''}
      ${keys.account ? accountSettings(keys.account, keys.acct || {}) : ''}
      <form class="pw-change" data-password>
        <h4 class="ctl-group">Password</h4>
        <label>Current password <input name="current" type="password" autocomplete="current-password" required></label>
        <label>New password <input name="password" type="password" minlength="8" autocomplete="new-password" required></label>
        <label>Type it again <input name="confirm" type="password" minlength="8" autocomplete="new-password" required></label>
        <div class="pw-buttons"><button type="submit" class="gold-button small">Change password</button>
          <button type="button" class="link-button" data-show-pw aria-pressed="false">Show</button></div>
        <p class="bag-hint" role="status">${esc(passwordMsg)}</p>
      </form>
      <div class="pw-buttons"><button type="button" class="gold-button small" data-signout>Log out</button>
        <button type="button" class="gold-button small" data-switch>Switch account</button></div>
      ${accounts ? `<h3 class="bag-sub">Saved accounts</h3>
      <p class="bag-hint">${cloud ? 'Saved privately online, so they follow you to any device you open the game on.' : 'Kept in this browser only.'} Passwords are stored scrambled, so they can't be shown.</p>
      <ul class="device-accounts">${accounts.map((a) => `<li><b>${esc(a.username)}</b> <small>${esc(a.email)}</small><br>${a.character ? `${esc(a.character.name)} · ${esc(RACES[a.character.race]?.name || a.character.race)} ${esc(CLASSES[a.character.cls]?.name || a.character.cls)} · Lv ${a.character.level} · ${money(a.character.coins)}` : 'No character yet'}</li>`).join('') || '<li>None</li>'}</ul>` : ''}
    </div>`;
  fillFlags(el);
}

// The highest-level players. `me` is your character's name, to mark your own row.
// The Overlord's challenge: shown at once to the challenger and to the King. The King has two real
// days to answer, or the crown passes to the challenger.
export function renderChallenge(el, court, me, message = '') {
  const ch = court.challenge, title = CASTLES[court.race].title;
  const left = Math.max(0, ch.at + CHALLENGE_ANSWER_MS - Date.now());
  const time = `${Math.floor(left / 3600000)} h ${Math.floor((left % 3600000) / 60000)} min`;
  let body;
  if (ch.settled) body = ch.king === me
    ? `<p>You didn't answer <b>${esc(ch.by)}</b>'s challenge within two days. The crown of the ${esc(title)} has passed to them, and you now stand among the Overlords.</p>`
    : `<p><b>${esc(ch.king)}</b> didn't answer your challenge within two days. <b>You are now the ${esc(title)}.</b></p>`;
  else if (ch.king === me) body = `<p><b>${esc(ch.by)}</b> has grown as strong as you and challenges you for the crown of the ${esc(title)}. You must fight.</p>
    ${ch.answered ? '<p class="bag-hint">You have accepted. The duel will be fought in the throne room once players can fight each other (not in the game yet).</p>'
      : `<p class="welcome-warn">Answer within <b>${time}</b>, or the crown passes to ${esc(ch.by)} without a fight.</p>
    <button type="button" class="gold-button" data-answer-challenge="${court.race}">Accept the duel</button>`}`;
  else body = `<p>You have grown as strong as the King. Your challenge has gone to <b>${esc(ch.king)}</b>, the ${esc(title)}: the two of you must fight for the crown.</p>
    ${ch.answered ? `<p class="bag-hint">${esc(ch.king)} has accepted. The duel will be fought in the throne room once players can fight each other (not in the game yet).</p>`
      : `<p class="bag-hint">If the King doesn't answer within <b>${time}</b>, the crown is yours.</p>`}`;
  el.innerHTML = `
    <div class="status-window challenge-window" role="dialog" aria-label="A challenge for the crown">
      <button type="button" class="sw-close" data-close aria-label="Close">×</button>
      <h2>${ch.settled ? 'The crown has passed' : 'A challenge for the crown'}</h2>
      ${body}
      <p class="shop-msg" role="status">${esc(message)}</p>
    </div>`;
}

export function renderRankings(el, players, me, courts = [], legends = []) {
  const rows = players === null ? '<p class="bag-hint">Loading…</p>'
    : players.length ? `<ol class="rankings">${players.map((p, i) => `
        <li class="${p.name === me ? 'me' : ''}"><span class="rk-place">${i + 1}</span>
          <span class="rk-name">${esc(p.name)}<small>${esc(RACES[p.race]?.name || p.race)} · ${esc(CLASSES[p.cls]?.name || p.cls)}</small></span>
          <span class="rk-level">Lv ${p.level}<small>${rankFor(p.level)}</small></span></li>`).join('')}</ol>`
      : '<p class="bag-hint">No players yet.</p>';
  el.innerHTML = `
    <div class="status-window rankings-window" role="dialog" aria-label="Top players">
      <button type="button" class="sw-close" data-close aria-label="Close">×</button>
      <h2>Top Players</h2>
      ${courts.length ? `<h3>The Monster Kings</h3>
      <p class="bag-hint">Each sits in a castle in the race's homeland, guarded by Overlords. A monster of the same race who beats the King takes the crown.</p>
      <ul class="crowns">${courts.map((c) => {
        const castle = castleOf(c.race);
        const empty = Date.now() - (c.slainAt || 0) < KING_RETURNS_MS;
        return `<li><b>${esc(CASTLES[c.race].title)}</b> <span>${empty ? `The throne is empty: ${esc(c.king.name)} takes it ${new Date((c.slainAt || 0) + KING_RETURNS_MS).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' })}` : `${esc(c.king.name)}${c.king.npc ? '' : ' <small>(a player)</small>'} · Lv ${c.king.level}`}</span>
          <small>${esc(castle?.castle || CASTLES[c.race].castle)} · ${c.overlords.length} Overlords</small></li>`;
      }).join('')}</ul>` : ''}
      <h3>Top players</h3>
      <p class="bag-hint">The highest-level characters right now.</p>
      ${rows}
      ${legends.length ? `<h3>Artifacts of the realm</h3>
      <p class="bag-hint">There is one of each in the whole world. Beat its guardian while it still rests there and it is yours, until you die for good.</p>
      <ul class="crowns">${legends.map((a) => `<li><b>${esc(a.icon)} ${esc(a.name)}</b> <span>${a.bearer ? `Borne by ${esc(a.bearer)}${a.bearer === me ? ' <small>(you)</small>' : ''}` : 'Unclaimed'}</span>
          <small>${esc(a.rests)} · needs level ${a.level}</small></li>`).join('')}</ul>` : ''}

    </div>`;
}

// What you see when you come into the realm: a short welcome and a Start button
// Esc with nothing open: leave the game for the title screen (still signed in), or play on.
// Where you stand is saved first, so you come back right there (see world.js arrive)
export function renderLeave(el) {
  el.innerHTML = `
    <div class="status-window leave-window" role="dialog" aria-label="Leave the game">
      <h2>Leave the game?</h2>
      <p>Everything is saved on its own. Next time you come back where you left off (outside, if you were in a cave, a Gate or a building).</p>
      <div class="leave-buttons">
        <button type="button" class="gold-button" data-leave>Leave</button>
        <button type="button" class="gold-button" data-close>Keep playing</button>
      </div>
      <p class="bag-hint"><button type="button" class="link-button" data-signout>Log out instead</button></p>
    </div>`;
}

export function renderWelcome(el, name, back = true) {
  el.innerHTML = `
    <div class="status-window welcome-window" role="dialog" aria-label="Welcome">
      <h2>${back ? 'Welcome back' : 'Welcome'}, ${esc(name)}</h2>
      <p>The realm awaits you.</p>
      <button type="button" class="gold-button" data-close>Start</button>
      <p class="welcome-warn">Be careful out there: from level ${WAIT_FROM_LEVEL}, if you die you must wait <b>${DEATH_WAIT_MS / 60000} minutes</b> before you play again. Outside the city gates other players can attack you; inside a city or town you are safe.</p>
      <p class="bag-hint">Every window is in the ☰ menu at the top of the screen, and in Controls, where every key can be changed.</p>
    </div>`;
}

// The Key guide, with the keys the player has now (Controls can change every one)
export function helpHtml() {
  const k = (id) => esc(keyOrName(id));
  const use = k('interact');
  // a Use part's key: its own if it has one, else the Use key
  const u = (part) => (codeFor(part) ? k(part) : use);
  const keysOf = (...ids) => ids.map((id) => codeFor(id)).filter(Boolean).map((c) => esc(keyName(c))).join(' ');
  const second = ['forward', 'left', 'back', 'right'].map((id) => codesFor(id)[1]).filter(Boolean).map((c) => esc(keyName(c))).join(' ');
  return `
  <div class="status-window help-window" role="dialog" aria-label="Key guide">
    <button type="button" class="sw-close" data-close aria-label="Close">×</button>
    <h2>Key Guide</h2>
    <p class="bag-hint">These are your keys now. Change any of them in Controls (☰ → Controls)${codeFor('controls') ? `, or ${k('controls')}` : ''}.</p>
    <dl>
      <div class="sw-row"><dt>Move</dt><dd>${keysOf('forward', 'left', 'back', 'right')}${second ? ` or ${second}` : ''}. Hold forward and press left or right to curve gently, even while sprinting. Back turns you round to face behind you. Tap forward twice quickly to keep walking on your own; tap forward or back to stop</dd></div>
      <div class="sw-row"><dt>Run</dt><dd>Hold ${k('run')}</dd></div>
      <div class="sw-row"><dt>Jump</dt><dd>${k('jump')}</dd></div>
      <div class="sw-row"><dt>Camera</dt><dd>Click the game once, then move the mouse to look around and steer; scroll to zoom</dd></div>
      <div class="sw-row"><dt>Attack / punch</dt><dd>Click${codeFor('attack') ? `, or ${k('attack')}` : ''} (touch: the fist button)</dd></div>
      <div class="sw-row"><dt>Lock on</dt><dd>${k('lockon')} holds the camera on the foe in front of you (touch: the target button). You face it and side-step round it. Press again to let go</dd></div>
      <div class="sw-row"><dt>Dodge roll</dt><dd>${k('dodge')}, or tap left, back or right twice quickly (touch: the roll button). Nothing can hit you in the middle of a roll. It uses stamina, the small green bar under you</dd></div>
      <div class="sw-row"><dt>Use</dt><dd>${use} uses what is in front of you: a prompt on screen says what. Each thing it does can have its own key (Controls → Use key)</dd></div>
      <div class="sw-row"><dt>Open / pick up</dt><dd>${u('use_open')} opens a chest or door in front of you; ${u('use_pickup')} picks up a torch or what lies on the ground, or packs up your tent</dd></div>
      <div class="sw-row"><dt>Trees</dt><dd>Young and dead trees, bushes: by hand. Pines: an axe and 15 STR (or 40 STR). Oaks: an axe and 22 STR (or 50). Swamp and Lumari trees: an axe and 28 to 32 STR. Great trees: a War Axe and 60 STR. Hitting a tree also tells you what it needs.</dd></div>
      <div class="sw-row"><dt>Close</dt><dd>${k('close')} frees the mouse and closes the window that is open. The ☰ button at the top shows every window and its key</dd></div>
      <div class="sw-row"><dt>Chat</dt><dd>${k('chat')} opens the chat even while the mouse turns the camera; send or press Esc to go back to the game</dd></div>
      <div class="sw-row"><dt>Status</dt><dd>${k('status')}</dd></div>
      <div class="sw-row"><dt>Bag and shop</dt><dd>${k('bag')} and ${k('shop')}</dd></div>
      <div class="sw-row"><dt>Quests</dt><dd>${k('quests')}</dd></div>
      <div class="sw-row"><dt>Skills</dt><dd>${k('skills')} opens them. Use a skill with its key (1 to 6 at first; you can change them), or tap its button</dd></div>
      <div class="sw-row"><dt>Hunting</dt><dd>Beat a wild creature, then ${u('use_body')} beside its wreck: drag it to a Salvager, or strip it yourself (with a knife, sword, dagger or axe) and recharge its drained cells with ${u('use_farm')} by a campfire. Ashfangs, Emberbrushes and bears carry no cell worth taking.</dd></div>
      <div class="sw-row"><dt>Campfires</dt><dd>Light one from Firewood in your bag. ${u('use_farm')} beside it recharges drained cells; with none to recharge, it puts your campfire out. Don't step in a lit fire: it burns you.</dd></div>
      <div class="sw-row"><dt>Creatures</dt><dd>${u('use_animal')} beside a calm creature: give it a fuel plant, hay or grain from your bag, or pet it. Farm creatures belong to the farmer: charge and pet them, don't hunt them.</dd></div>
      <div class="sw-row"><dt>Farm creatures</dt><dd>Buy a Bloomhorn, Springhorn, Coilfleece, Sparkplume or Fanplume at a Farm Stand. Stand on your own land set to Farm, open the Pets, mounts &amp; ships window (${k('pets')}), go to Farm creatures and press "Let one out here" (6 to a plot). It stays on that plot. When it is ready, ${u('use_animal')} beside it collects its coolant, wire wool or spark pods; otherwise it pets or charges it. Charge spark pods at a campfire. Sell the creature and it leaves your land.</dd></div>
      <div class="sw-row"><dt>Growing crops</dt><dd>Buy seeds at a Farm Stand and press ${u('use_farm')} by one of the farm's visitors' beds to plant them (or dig your own beds with a Hoe on land you set to Farm). They grow while you are away; a Watering Can filled at water makes them grow faster. ${u('use_farm')} again when ripe to harvest.</dd></div>
      <div class="sw-row"><dt>Pets, mounts &amp; ships</dt><dd>${k('pets')} opens the Pets, mounts &amp; ships window (they are not kept in the bag). Pets &amp; mounts: every Galemane, Packling, Dunestrider, wyvern, dragon and hatchling you own, each with its own size, colour, speed, strength and health, its level and skills, and its orders (fight with you, just follow, stay, go home or to your land, or go free). A pet earns EXP from the kills it helps with. One that falls in a fight is lost unless you use a Emberwing Feather on it within 15 seconds (${u('use_animal')} beside it). Dragons and wyverns can be tamed by offering them drained cells (${u('use_animal')}) again and again, or by wearing them down and using a Dragon Bridle. Farm creatures: how many of each you have and how many are out, and letting one out on your Farm land. Ships: every boat you own, where the one in the water lies, and putting one in the water when you stand at a harbour</dd></div>
      <div class="sw-row"><dt>Riding</dt><dd>Buy a Galemane, Dunestrider or Packling at a Farm Stand (only farms sell them), or tame a wild Galemane or Dunestrider: stand still with a carrot or a button cell in your bag and give it one 3 times. One key for every mount: ${k('mount')} calls the mount you chose in the Pets, mounts &amp; ships window, gets you on beside it, and gets you off. Run to gallop. To charge it, pick a mount cell, hay, grain, a carrot or a button cell in your bag, press "Hold in hand", then ${u('use_animal')} beside it. On a dragon or wyvern: it flies where you look, hold the left mouse button to breathe at the dot, ${k('mount')} in the air lands.</dd></div>
      <div class="sw-row"><dt>Energy</dt><dd>Every being is a Construct run by a Heart Gem. Use a cell, a can, a battery or a Heart Gem before the Energy bar runs out. Low: your frame repairs slowly. Drained: you slowly lose HP and hit softer.</dd><dt>Heart Gems</dt><dd>Every creature you beat leaves its Heart Gem, brighter the higher its level. Sell it, or use it for Energy and GP.</dd></div>
      <div class="sw-row"><dt>Elements</dt><dd>Nothing here is magic. Your body stores each element in a cell of the Element Tank in your chest, and your Heart Gem drives it out through your palms or a staff. Every Element Art and element skill takes GP and a little of its element. Refill a cell with a bottle of that element (sold with the remedies), or stand where the element is: by a lit campfire, in the rain or the sea, in a thunderstorm, on a high peak, in a cave, among trees, in daylight, in the dark. See it all in Status, under "Element Tank and what is inside you".</dd></div>
      <div class="sw-row"><dt>Sleep</dt><dd>${k('sleep')}, inside your tent, by a campfire or by a torch (lowers Fatigue; fastest in a tent)</dd></div>
      <div class="sw-row"><dt>Tent</dt><dd>${k('tent')} pitches your tent in front of you (buy one in the shop, or craft it from 8 logs). Press ${k('tent')} beside it to pack it up</dd></div>
      <div class="sw-row"><dt>Torches</dt><dd>${k('torch')} places one (buy them in the shop; they keep monsters away at night). Press ${k('torch')} beside one to pick it back up</dd></div>
      <div class="sw-row"><dt>Caves</dt><dd>Walk into the dark shaft at the back of a cave to go down. Underground, ${k('torch')} lights a torch in your hand. Swing at glowing veins to mine ore, break nests, beat the boss and open its chest with ${u('use_open')}, then buy the cave. The shaft of daylight takes you back up</dd></div>
      <div class="sw-row"><dt>World map</dt><dd>${k('map')}</dd></div>
      <div class="sw-row"><dt>Portals</dt><dd>Stand on a portal stone (purple rings on the map) and press ${k('portal')}. Pick where to go on the map, see the fee, then pay. Portals only reach other portals on the same continent. The Central City has two: a public one outside the south gate, and the castle's private one on Castle Hill, only for Emperors, Guild Masters on council days and an Emperor's guests on trade days</dd></div>
      <div class="sw-row"><dt>Land</dt><dd>${k('land')} shows the grid of plots; tap a square to buy it or manage it</dd></div>
      <div class="sw-row"><dt>Top players</dt><dd>${k('rankings')}</dd></div>
      <div class="sw-row"><dt>Settings</dt><dd>${k('settings')} (a free camera, or one that follows your body)</dd></div>
      <div class="sw-row"><dt>Swim</dt><dd>Walk into deep water</dd></div>
      <div class="sw-row"><dt>Touch</dt><dd>The stick on the left moves in any direction; drag on the right to turn the camera</dd></div>
    </dl>
  </div>`;
}

// What a class can do, and what to aim for
export function classGuide(cls) {
  const g = CLASS_GUIDE[cls];
  if (!g) return '';
  return `<div class="class-guide"><div><h4>What you can do</h4><ul>${g.can.map((t) => `<li>${t}</li>`).join('')}</ul></div>
    <div><h4>Your goals</h4><ul>${g.goals.map((t) => `<li>${t}</li>`).join('')}</ul></div></div>`;
}
